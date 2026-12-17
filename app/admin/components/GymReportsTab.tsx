"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Printer,
  TrendingUp,
  Users,
  CalendarCheck,
  Wallet,
  Award,
  Clock,
} from "lucide-react";
import type { Member, Payment, Attendance, Expense } from "@/lib/gym-store";
import type { Lead } from "@/lib/leads-store";
import { formatAdminFCFA, formatMemberNumber } from "./ui/AdminFormatters";
import { CATEGORY_LABELS } from "./GymPaymentsTab";
import { getMemberInitials } from "@/lib/member-photo";

type ReportPeriod = "today" | "week" | "month" | "prev_month" | "year" | "all";

interface GymReportsTabProps {
  members: Member[];
  payments: Payment[];
  attendances: Attendance[];
  expenses: Expense[];
  leads: Lead[];
  isSuperAdmin: boolean;
}

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  today: "Aujourd'hui",
  week: "7 derniers jours",
  month: "Ce mois-ci",
  prev_month: "Mois dernier",
  year: "Cette année",
  all: "Tout l'historique",
};

function getPeriodRange(period: ReportPeriod): { start: Date | null; end: Date | null } {
  const now = new Date();
  if (period === "all") return { start: null, end: null };

  if (period === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { start, end };
  }

  if (period === "week") {
    const start = new Date(now.getTime() - 6 * 86400000);
    start.setHours(0, 0, 0, 0);
    return { start, end: now };
  }

  if (period === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { start, end: now };
  }

  if (period === "prev_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return { start, end };
  }

  // year
  const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  return { start, end: now };
}

function isWithinRange(dateStr: string | undefined | null, start: Date | null, end: Date | null): boolean {
  if (!dateStr) return false;
  if (!start && !end) return true;
  const d = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00`) : new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

export default function GymReportsTab({
  members,
  payments,
  attendances,
  expenses,
  leads,
  isSuperAdmin,
}: GymReportsTabProps) {
  const [period, setPeriod] = useState<ReportPeriod>("month");

  const report = useMemo(() => {
    const { start, end } = getPeriodRange(period);

    const periodPayments = payments.filter((p) => isWithinRange(p.created_at, start, end));
    const periodExpenses = expenses.filter(
      (e) => !e.deleted_at && isWithinRange(e.paid_at || e.created_at, start, end)
    );
    const periodAttendances = attendances.filter((a) =>
      isWithinRange(a.checked_in_at, start, end)
    );
    const newMembers = members.filter((m) => isWithinRange(m.created_at, start, end));
    const periodLeads = leads.filter((l) => isWithinRange(l.created_at, start, end));

    const totalRevenue = periodPayments.reduce((s, p) => s + (Number(p.amount_fcfa) || 0), 0);
    const totalExpenses = periodExpenses.reduce((s, e) => s + (Number(e.amount_fcfa) || 0), 0);
    const netResult = totalRevenue - totalExpenses;

    // Ventilation par mode de paiement
    const methods: ("Wave" | "Orange Money" | "Espèces")[] = ["Wave", "Orange Money", "Espèces"];
    const byMethod = methods.map((method) => {
      const items = periodPayments.filter((p) => p.method === method);
      const amount = items.reduce((s, p) => s + (Number(p.amount_fcfa) || 0), 0);
      const pct = totalRevenue > 0 ? Math.round((amount / totalRevenue) * 100) : 0;
      return { method, count: items.length, amount, pct };
    });

    // Ventilation des dépenses par catégorie
    const expenseByCategoryMap = new Map<string, number>();
    for (const exp of periodExpenses) {
      expenseByCategoryMap.set(
        exp.category,
        (expenseByCategoryMap.get(exp.category) || 0) + (Number(exp.amount_fcfa) || 0)
      );
    }
    const byExpenseCategory = Array.from(expenseByCategoryMap.entries())
      .map(([cat, amount]) => ({
        category: cat,
        label: CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS] || cat,
        amount,
        pct: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Statut global des membres
    const activeCount = members.filter((m) => m.status === "actif").length;
    const soonCount = members.filter((m) => m.status === "expire_bientot").length;
    const expiredCount = members.filter((m) => m.status === "expire").length;
    const retentionPct =
      members.length > 0 ? Math.round(((activeCount + soonCount) / members.length) * 100) : 0;

    // Répartition des membres par formule
    const planMap = new Map<string, number>();
    for (const m of members) {
      const key = (m.plan_id || "mensuel").toUpperCase();
      planMap.set(key, (planMap.get(key) || 0) + 1);
    }
    const byPlan = Array.from(planMap.entries())
      .map(([plan, count]) => ({
        plan,
        count,
        pct: members.length > 0 ? Math.round((count / members.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Analyse horaire des présences & méthode (QR vs Téléphone/Manuel)
    let morning = 0; // < 12h
    let afternoon = 0; // 12h - 16h59
    let evening = 0; // >= 17h
    let qrCheckIns = 0;
    let manualCheckIns = 0;

    const attendanceCountByMember = new Map<string, number>();
    for (const att of periodAttendances) {
      if (att.method === "qr_code") qrCheckIns++;
      else manualCheckIns++;

      const hour = new Date(att.checked_in_at).getHours();
      if (hour < 12) morning++;
      else if (hour < 17) afternoon++;
      else evening++;

      attendanceCountByMember.set(
        att.member_id,
        (attendanceCountByMember.get(att.member_id) || 0) + 1
      );
    }

    // Top 5 membres les plus assidus sur la période
    const topMembers = Array.from(attendanceCountByMember.entries())
      .map(([memberId, visits]) => {
        const found = members.find((m) => m.id === memberId);
        return {
          id: memberId,
          name: found?.full_name || "Membre",
          code: formatMemberNumber(found?.member_number, memberId),
          photo_url: found?.photo_url || null,
          visits,
        };
      })
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 5);

    const uniqueDays = new Set(periodAttendances.map((a) => a.checked_in_at.slice(0, 10))).size;
    const avgDailyVisits =
      uniqueDays > 0 ? Math.round((periodAttendances.length / uniqueDays) * 10) / 10 : 0;

    return {
      periodPayments,
      periodExpenses,
      periodAttendances,
      newMembers,
      periodLeads,
      totalRevenue,
      totalExpenses,
      netResult,
      byMethod,
      byExpenseCategory,
      activeCount,
      soonCount,
      expiredCount,
      retentionPct,
      byPlan,
      morning,
      afternoon,
      evening,
      qrCheckIns,
      manualCheckIns,
      topMembers,
      avgDailyVisits,
    };
  }, [period, members, payments, attendances, expenses, leads]);

  const handleExportReportCSV = () => {
    const lines: string[] = [
      `RAPPORT D'ACTIVITE SAMBA FITNESS NDIOUM — ${PERIOD_LABELS[period]}`,
      `Genere le;${new Date().toLocaleString("fr-FR")}`,
      "",
      "INDICATEUR;VALEUR",
      `Encaissements (${PERIOD_LABELS[period]});${report.totalRevenue} FCFA (${report.periodPayments.length} paiements)`,
      ...(isSuperAdmin
        ? [
            `Depenses (${PERIOD_LABELS[period]});${report.totalExpenses} FCFA`,
            `Benefice Net (${PERIOD_LABELS[period]});${report.netResult} FCFA`,
          ]
        : []),
      `Nouveaux membres inscrits;${report.newMembers.length}`,
      `Total membres actifs / sous 7j / expires;${report.activeCount} / ${report.soonCount} / ${report.expiredCount}`,
      `Taux de membres en regle;${report.retentionPct}%`,
      `Total passages enregistres;${report.periodAttendances.length} (Moyenne ${report.avgDailyVisits}/jour actif)`,
      `Passages par QR Code vs Verification Telephone/Manuel;${report.qrCheckIns} QR / ${report.manualCheckIns} Manuel`,
      `Nouveaux prospects web;${report.periodLeads.length}`,
      "",
      "DETAIL PAR MODE DE PAIEMENT;TRANSACTIONS;MONTANT FCFA;PART",
      ...report.byMethod.map(
        (m) => `${m.method};${m.count};${m.amount};${m.pct}%`
      ),
    ];

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + lines.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `rapport_sambafitness_${period}_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* ── EN-TÊTE & SÉLECTEUR DE PÉRIODE ───────────────────────────── */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#121214] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 size={19} className="text-lime-400" />
            <h2 className="text-base font-black uppercase text-white sm:text-lg">
              Rapports &amp; Bilans d&apos;Activité
            </h2>
          </div>
          <p className="mt-1 text-xs text-white/55">
            Consultez et exportez les performances financières, les adhésions et la fréquentation de la salle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-black/50 p-1">
            {(Object.keys(PERIOD_LABELS) as ReportPeriod[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                  period === key
                    ? "bg-lime-400 text-black"
                    : "text-white/60 hover:text-white"
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportReportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-lime-400/40 bg-lime-400/10 px-3.5 py-2 text-xs font-bold text-lime-300 hover:bg-lime-400 hover:text-black transition"
          >
            <Download size={13} />
            <span>Exporter CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10 transition"
          >
            <Printer size={13} />
            <span>Imprimer</span>
          </button>
        </div>
      </div>

      {/* ── CARTES KPI DE LA PÉRIODE ─────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
          <div className="flex items-center justify-between text-xs text-white/55">
            <span>Encaissements ({PERIOD_LABELS[period]})</span>
            <Wallet size={15} className="text-lime-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-lime-400">
            {formatAdminFCFA(report.totalRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            {report.periodPayments.length} règlement(s) enregistré(s)
          </p>
        </div>

        {isSuperAdmin ? (
          <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
            <div className="flex items-center justify-between text-xs text-white/55">
              <span>Résultat Net ({PERIOD_LABELS[period]})</span>
              <TrendingUp size={15} className="text-emerald-400" />
            </div>
            <p
              className={`mt-2 text-2xl font-black ${
                report.netResult >= 0 ? "text-white" : "text-red-400"
              }`}
            >
              {formatAdminFCFA(report.netResult)}
            </p>
            <p className="mt-1 text-[11px] text-white/45">
              Charges : {formatAdminFCFA(report.totalExpenses)}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
            <div className="flex items-center justify-between text-xs text-white/55">
              <span>Prospects Web reçus</span>
              <TrendingUp size={15} className="text-cyan-400" />
            </div>
            <p className="mt-2 text-2xl font-black text-white">{report.periodLeads.length}</p>
            <p className="mt-1 text-[11px] text-white/45">Sur la période sélectionnée</p>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
          <div className="flex items-center justify-between text-xs text-white/55">
            <span>Fréquentation ({PERIOD_LABELS[period]})</span>
            <CalendarCheck size={15} className="text-amber-300" />
          </div>
          <p className="mt-2 text-2xl font-black text-white">
            {report.periodAttendances.length}{" "}
            <span className="text-sm font-semibold text-white/50">entrées</span>
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            Moyenne : {report.avgDailyVisits} passage(s) / jour actif
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
          <div className="flex items-center justify-between text-xs text-white/55">
            <span>Base Adhérents &amp; Rétention</span>
            <Users size={15} className="text-lime-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-white">
            {report.retentionPct}%{" "}
            <span className="text-sm font-semibold text-lime-400">en règle</span>
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            +{report.newMembers.length} nouveau(x) membre(s) sur la période
          </p>
        </div>
      </div>

      {/* ── GRILLE DÉTAILLÉE : PAIEMENTS, ADHÉRENTS & FRÉQUENTATION ──── */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* 1. Ventilation Financière */}
        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5 space-y-4">
          <h3 className="text-sm font-black uppercase text-white">
            1. Encaissements par Canal
          </h3>
          <div className="space-y-3">
            {report.byMethod.map((item) => (
              <div key={item.method} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    {item.method}{" "}
                    <span className="text-white/40 font-normal">({item.count})</span>
                  </span>
                  <span className="font-mono font-bold text-lime-400">
                    {formatAdminFCFA(item.amount)} ({item.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    style={{ width: `${Math.max(item.pct, item.amount > 0 ? 4 : 0)}%` }}
                    className="h-full rounded-full bg-lime-400"
                  />
                </div>
              </div>
            ))}
          </div>

          {isSuperAdmin && report.byExpenseCategory.length > 0 && (
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-white/60">
                Principales dépenses ({PERIOD_LABELS[period]})
              </p>
              {report.byExpenseCategory.map((cat) => (
                <div key={cat.category} className="flex items-center justify-between text-xs">
                  <span className="text-white/75">{cat.label}</span>
                  <span className="font-mono font-semibold text-red-300">
                    {formatAdminFCFA(cat.amount)} ({cat.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Structure des Adhérents & Formules */}
        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5 space-y-4">
          <h3 className="text-sm font-black uppercase text-white">
            2. État du Parc Adhérents ({members.length})
          </h3>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-lime-400/25 bg-lime-400/10 p-2.5">
              <p className="text-lg font-black text-lime-400">{report.activeCount}</p>
              <p className="text-[10px] font-bold uppercase text-lime-200/80">Actifs</p>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-2.5">
              <p className="text-lg font-black text-amber-300">{report.soonCount}</p>
              <p className="text-[10px] font-bold uppercase text-amber-200/80">Sous 7j</p>
            </div>
            <div className="rounded-xl border border-red-500/25 bg-red-500/10 p-2.5">
              <p className="text-lg font-black text-red-400">{report.expiredCount}</p>
              <p className="text-[10px] font-bold uppercase text-red-200/80">Expirés</p>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-white/60">
              Répartition par formule
            </p>
            {report.byPlan.map((p) => (
              <div key={p.plan} className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white/80">{p.plan}</span>
                <span className="font-mono text-white/60">
                  {p.count} membre(s) • <strong className="text-lime-400">{p.pct}%</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Heures d'affluence & Top Assiduité */}
        <div className="rounded-2xl border border-white/10 bg-[#121212] p-5 space-y-4">
          <h3 className="text-sm font-black uppercase text-white">
            3. Affluence &amp; Assiduité
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
              <span className="flex items-center gap-1.5 text-white/70">
                <Clock size={13} className="text-lime-400" />
                <span>Matin (avant 12h)</span>
              </span>
              <strong className="text-white">{report.morning} passages</strong>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
              <span className="flex items-center gap-1.5 text-white/70">
                <Clock size={13} className="text-amber-300" />
                <span>Après-midi (12h – 17h)</span>
              </span>
              <strong className="text-white">{report.afternoon} passages</strong>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
              <span className="flex items-center gap-1.5 text-white/70">
                <Clock size={13} className="text-cyan-300" />
                <span>Soirée (17h – 23h)</span>
              </span>
              <strong className="text-white">{report.evening} passages</strong>
            </div>
            <p className="pt-1 text-[11px] text-white/45">
              Mode de contrôle : <strong className="text-white/80">{report.qrCheckIns}</strong> scan(s) QR •{" "}
              <strong className="text-white/80">{report.manualCheckIns}</strong> vérification(s) téléphone/accueil
            </p>
          </div>

          <div className="border-t border-white/10 pt-3 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Award size={14} />
              <span>Top 5 Membres les plus assidus</span>
            </p>
            {report.topMembers.length === 0 ? (
              <p className="text-xs text-white/40">Aucun passage sur cette période.</p>
            ) : (
              <div className="space-y-2">
                {report.topMembers.map((tm) => (
                  <div
                    key={tm.id}
                    className="flex items-center justify-between rounded-lg border border-white/5 bg-black/40 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      {tm.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tm.photo_url}
                          alt={tm.name}
                          className="h-6 w-6 rounded-full object-cover border border-lime-400/50"
                        />
                      ) : (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white/70">
                          {getMemberInitials(tm.name)}
                        </span>
                      )}
                      <span className="font-semibold text-white">{tm.name}</span>
                    </div>
                    <span className="font-mono font-bold text-lime-400">
                      {tm.visits} séance(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
