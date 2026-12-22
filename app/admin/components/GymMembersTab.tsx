"use client";

import { useState, useRef } from "react";
import { Users, X, Eye, QrCode, CreditCard, UserCheck, Camera, Calendar, Printer } from "lucide-react";
import type { Member, Payment, Attendance } from "@/lib/gym-store";
import type { Lead } from "@/lib/leads-store";
import MemberBadgeCardModal from "./MemberBadgeCardModal";
import MemberCardsPrintModal from "./MemberCardsPrintModal";
import MemberDetailsDrawer from "./MemberDetailsDrawer";
import GymRelancesTab from "./GymRelancesTab";
import LeadsTab from "./LeadsTab";
import { formatSenegalPhoneForWhatsApp } from "@/lib/whatsapp";
import { formatAdminDate, formatMemberNumber } from "./ui/AdminFormatters";
import { compressMemberPhotoFile, getMemberInitials } from "@/lib/member-photo";

const PLAN_DURATION_PRESETS: {
  id: string;
  label: string;
  defaultMonths: number;
}[] = [
  { id: "mensuel", label: "Forfait Mensuel — 1 mois (15 000 FCFA)", defaultMonths: 1 },
  { id: "trimestriel", label: "Forfait Trimestriel — 3 mois (40 000 FCFA)", defaultMonths: 3 },
  { id: "semestriel", label: "Forfait Semestriel — 6 mois (75 000 FCFA)", defaultMonths: 6 },
  { id: "annuel", label: "Forfait Annuel — 12 mois (140 000 FCFA)", defaultMonths: 12 },
  { id: "muscu-cardio", label: "Muscu & Cardio (Essentiel) — 1 mois", defaultMonths: 1 },
  { id: "complete", label: "Formule Complète (Tout inclus) — 1 mois", defaultMonths: 1 },
  { id: "coaching", label: "Coaching personnalisé — 1 mois", defaultMonths: 1 },
];

function computeEndDateISO(baseDateISO: string, monthsToAdd: number): string {
  const [y, m, d] = baseDateISO.split("-").map(Number);
  const base = y && m && d ? new Date(y, m - 1, d) : new Date();
  base.setMonth(base.getMonth() + monthsToAdd);
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, "0");
  const dd = String(base.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface GymMembersTabProps {
  members: Member[];
  payments?: Payment[];
  attendances?: Attendance[];
  isSuperAdmin: boolean;
  onSaveMember: (
    data: Omit<Member, "id" | "status" | "created_at" | "updated_at"> & { id?: string }
  ) => Promise<boolean | void>;
  onDeleteMember: (id: string, name: string) => Promise<void>;
  onQuickCheckIn: (memberId: string) => Promise<boolean | void>;
  onOpenPaymentForMember: (member: Member) => void;
  showFeedback: (type: "success" | "error", text: string) => void;
  initialSubTab?: "list" | "relances" | "leads";
  defaultOpenCreate?: boolean;
  leads?: Lead[];
  isPending?: boolean;
  onRefreshLeads?: () => void;
  onExportLeadsCSV?: () => void;
  onUpdateLeadStatus?: (id: string, status: Lead["status"]) => void;
  onArchiveBatchLeads?: (ids: string[]) => void;
  onDeleteLead?: (id: string, name: string) => void;
  onStartConvertLead?: (lead: Lead) => void;
}

export default function GymMembersTab({
  members,
  payments = [],
  attendances = [],
  isSuperAdmin,
  onSaveMember,
  onDeleteMember,
  onQuickCheckIn,
  onOpenPaymentForMember,
  showFeedback,
  initialSubTab = "list",
  defaultOpenCreate = false,
  leads = [],
  isPending = false,
  onRefreshLeads = () => {},
  onExportLeadsCSV = () => {},
  onUpdateLeadStatus = () => {},
  onArchiveBatchLeads,
  onDeleteLead = () => {},
  onStartConvertLead = () => {},
}: GymMembersTabProps) {
  const [subTab, setSubTab] = useState<"list" | "relances" | "leads">(initialSubTab);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isModalOpen, setIsModalOpen] = useState(defaultOpenCreate);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [badgeMember, setBadgeMember] = useState<Member | null>(null);
  const [drawerMember, setDrawerMember] = useState<Member | null>(null);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [isPrintCenterOpen, setIsPrintCenterOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form State
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+221 ");
  const [planId, setPlanId] = useState("mensuel");
  const [durationMonths, setDurationMonths] = useState(1);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    return computeEndDateISO(todayStr, 1);
  });
  const [showCustomDates, setShowCustomDates] = useState(false);
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const memberPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const openCreateModal = () => {
    setEditingMember(null);
    setFullName("");
    setPhone("+221 ");
    setPlanId("mensuel");
    setDurationMonths(1);

    const todayStr = new Date().toISOString().split("T")[0];
    setStartDate(todayStr);
    setEndDate(computeEndDateISO(todayStr, 1));
    setShowCustomDates(false);
    setNotes("");
    setPhotoUrl(null);
    setIsModalOpen(true);
  };

  const openEditModal = (member: Member) => {
    setEditingMember(member);
    setFullName(member.full_name);
    setPhone(member.phone);
    setPlanId(member.plan_id);
    const preset = PLAN_DURATION_PRESETS.find((p) => p.id === member.plan_id);
    setDurationMonths(preset?.defaultMonths || 1);
    setStartDate(member.start_date);
    setEndDate(member.end_date);
    setShowCustomDates(false);
    setNotes(member.notes || "");
    setPhotoUrl(member.photo_url || null);
    setIsModalOpen(true);
  };

  const handlePlanSelect = (newPlanId: string) => {
    setPlanId(newPlanId);
    const preset = PLAN_DURATION_PRESETS.find((p) => p.id === newPlanId);
    const months = preset?.defaultMonths || 1;
    setDurationMonths(months);
    const baseStart = startDate || new Date().toISOString().split("T")[0];
    setStartDate(baseStart);
    setEndDate(computeEndDateISO(baseStart, months));
  };

  const applyDuration = (months: number) => {
    setDurationMonths(months);
    const baseStart = startDate || new Date().toISOString().split("T")[0];
    setStartDate(baseStart);
    setEndDate(computeEndDateISO(baseStart, months));
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressMemberPhotoFile(file);
      setPhotoUrl(compressed);
    } catch {
      showFeedback("error", "Impossible de charger cette photo.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !endDate) {
      showFeedback("error", "Veuillez remplir tous les champs obligatoires.");
      return;
    }

    setSaving(true);
    try {
      const ok = await onSaveMember({
        id: editingMember?.id,
        full_name: fullName.trim(),
        phone: phone.trim(),
        plan_id: planId,
        start_date: startDate || new Date().toISOString().split("T")[0],
        end_date: endDate,
        notes: notes.trim() || null,
        photo_url: photoUrl,
        qr_token: editingMember?.qr_token,
      });
      if (ok === false) return;
      if (!editingMember) {
        setStatusFilter("all");
        setSearch("");
        setSubTab("list");
      }
      setIsModalOpen(false);
      showFeedback("success", editingMember ? "Fiche membre modifiée." : "Nouveau membre inscrit avec succès !");
    } catch {
      showFeedback("error", "Impossible d'enregistrer le membre.");
    } finally {
      setSaving(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    const matchesStatus =
      statusFilter === "all" ? true : m.status.toLowerCase() === statusFilter.toLowerCase();
    const q = search.trim().toLowerCase();
    const numFormatted = formatMemberNumber(m.member_number, m.id).toLowerCase();
    const matchesSearch =
      !q ||
      m.full_name.toLowerCase().includes(q) ||
      numFormatted.includes(q) ||
      m.phone.includes(search) ||
      (m.notes && m.notes.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  // Synchroniser le membre du tiroir si les données ont changé
  const activeDrawerMember = drawerMember
    ? members.find((m) => m.id === drawerMember.id) || drawerMember
    : null;

  return (
    <div className="space-y-6">
      {/* ── VUE RELANCES ────────────────────────────────────────────── */}
      {subTab === "relances" && (
        <GymRelancesTab
          members={members}
          onOpenPaymentForMember={onOpenPaymentForMember}
        />
      )}

      {/* ── VUE DEMANDES WEB ────────────────────────────────────────── */}
      {subTab === "leads" && (
        <LeadsTab
          leads={leads}
          isSuperAdmin={isSuperAdmin}
          isPending={isPending}
          onRefresh={onRefreshLeads}
          onExportCSV={onExportLeadsCSV}
          onUpdateStatus={onUpdateLeadStatus}
          onArchiveSelected={onArchiveBatchLeads}
          onDeleteLead={onDeleteLead}
          onStartConvertLead={onStartConvertLead}
        />
      )}

      {/* ── VUE LISTE DES ADHÉRENTS ──────────────────────────────────── */}
      {subTab === "list" && (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121212]">
          {/* ── BARRE D'OUTILS ET FILTRES RAPIDES PAR STATUT ─────────── */}
          <div className="flex flex-col gap-3 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <input
                type="text"
                placeholder="Rechercher par nom, téléphone ou SF-0001..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full sm:w-64 rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-xs text-white placeholder-white/30 focus:border-lime-400 focus:outline-none"
              />

              {/* Boutons filtres statuts directs */}
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-black/50 p-1">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    statusFilter === "all" ? "bg-white text-black" : "text-white/60 hover:text-white"
                  }`}
                >
                  Tous ({members.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("actif")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    statusFilter === "actif"
                      ? "bg-lime-400 text-black"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Actifs ({members.filter((m) => m.status === "actif").length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("expire_bientot")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    statusFilter === "expire_bientot"
                      ? "bg-amber-400 text-black"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Sous 7j ({members.filter((m) => m.status === "expire_bientot").length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("expire")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    statusFilter === "expire"
                      ? "bg-red-500 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Expirés ({members.filter((m) => m.status === "expire").length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPrintCenterOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-lime-400/35 bg-lime-400/10 px-3.5 py-2 text-xs font-bold text-lime-300 transition hover:bg-lime-400 hover:text-black"
                title="Imprimer sur planche A4 (taille réelle) ou télécharger un Pack ZIP pour un imprimeur"
              >
                <Printer size={14} />
                <span>
                  {selectedCardIds.length > 0
                    ? `Tirer les cartes (${selectedCardIds.length})`
                    : "Tirer les cartes"}
                </span>
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="rounded-xl bg-lime-400 px-4 py-2 text-xs font-bold text-black transition hover:bg-lime-300"
              >
                + Inscrire un membre
              </button>
            </div>
          </div>

          {/* ── LISTE DES MEMBRES ─────────────────────────────────────── */}
          {filteredMembers.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-white/5 bg-white/[0.02] text-zinc-400">
                <Users size={18} strokeWidth={1.75} />
              </div>
              <h3 className="mt-3 text-sm font-medium text-white">Aucun membre trouvé</h3>
              <p className="mt-1 text-xs text-white/50">
                {search || statusFilter !== "all"
                  ? "Aucun résultat ne correspond à votre filtre."
                  : "Cliquez sur « + Inscrire un membre » pour ajouter votre premier adhérent."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-black/40 text-xs font-semibold text-white/60">
                    <th className="w-10 py-3 pl-5 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Sélectionner tous les membres affichés"
                        checked={
                          filteredMembers.length > 0 &&
                          filteredMembers.every((m) => selectedCardIds.includes(m.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedCardIds(filteredMembers.map((m) => m.id));
                          } else {
                            setSelectedCardIds([]);
                          }
                        }}
                        className="h-3.5 w-3.5 rounded border-white/20 bg-black accent-lime-400 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4">Adhérent</th>
                    <th className="py-3 px-4">Formule</th>
                    <th className="py-3 px-4">Échéance</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-5 text-right">Actions rapides</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {filteredMembers.map((member) => {
                    const whatsappNumber = formatSenegalPhoneForWhatsApp(member.phone);
                    const whatsappMsg = encodeURIComponent(
                      `Bonjour ${member.full_name}, c'est Samba Diop de Samba Fitness Ndioum.`
                    );
                    const isExpired = member.status === "expire";

                    return (
                      <tr
                        key={member.id}
                        onClick={() => setDrawerMember(member)}
                        className="cursor-pointer transition hover:bg-white/[0.03]"
                      >
                        <td
                          className="w-10 py-3.5 pl-5 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Sélectionner la carte de ${member.full_name}`}
                            checked={selectedCardIds.includes(member.id)}
                            onChange={() =>
                              setSelectedCardIds((prev) =>
                                prev.includes(member.id)
                                  ? prev.filter((id) => id !== member.id)
                                  : [...prev, member.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-white/20 bg-black accent-lime-400 cursor-pointer"
                          />
                        </td>
                        {/* Photo + Nom & Téléphone */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {member.photo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={member.photo_url}
                                alt={member.full_name}
                                className="h-9 w-9 shrink-0 rounded-full object-cover border border-lime-400/50"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[11px] font-bold text-white/60">
                                {getMemberInitials(member.full_name)}
                              </div>
                            )}
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white hover:text-lime-400 transition">
                                  {member.full_name}
                                </span>
                                <span className="font-mono text-[10px] text-lime-400 font-semibold rounded bg-lime-400/10 border border-lime-400/25 px-1.5 py-0.5">
                                  {formatMemberNumber(member.member_number, member.id)}
                                </span>
                              </div>
                              <div
                                className="flex items-center gap-2 mt-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="font-mono text-[11px] text-white/50">{member.phone}</span>
                                <a
                                  href={`https://wa.me/${whatsappNumber}?text=${whatsappMsg}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 hover:bg-emerald-500 hover:text-black transition"
                                  title="Ouvrir WhatsApp"
                                >
                                  WhatsApp
                                </a>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Formule */}
                        <td className="py-3.5 px-4">
                          <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-white/80 uppercase">
                            {member.plan_id}
                          </span>
                        </td>

                        {/* Période */}
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-white">
                            {formatAdminDate(member.end_date)}
                          </div>
                          <div className="text-[10px] text-white/40">
                            Début : {formatAdminDate(member.start_date)}
                          </div>
                        </td>

                        {/* Statut */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              member.status === "actif"
                                ? "bg-lime-400/10 text-lime-400 border border-lime-400/30"
                                : member.status === "expire_bientot"
                                ? "bg-amber-400/10 text-amber-300 border border-amber-400/30"
                                : "bg-red-400/10 text-red-400 border border-red-400/30"
                            }`}
                          >
                            {member.status === "actif"
                              ? "Actif"
                              : member.status === "expire_bientot"
                              ? "Expire bientôt"
                              : "Expiré"}
                          </span>
                        </td>

                        {/* Actions épurées */}
                        <td
                          className="py-3.5 px-5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {/* Pointer présence (si actif) ou Encaisser (si expiré) */}
                            {!isExpired ? (
                              <button
                                type="button"
                                onClick={() => void onQuickCheckIn(member.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-lime-400/30 bg-lime-400/10 px-2.5 py-1.5 text-xs font-semibold text-lime-400 hover:bg-lime-400 hover:text-black transition"
                                title="Pointer sa présence"
                              >
                                <UserCheck size={13} />
                                <span>Pointer</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenPaymentForMember(member)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 transition"
                                title="Renouveler l'abonnement expiré"
                              >
                                <CreditCard size={13} />
                                <span>Renouveler</span>
                              </button>
                            )}

                            {/* Badge / QR Code */}
                            <button
                              type="button"
                              onClick={() => setBadgeMember(member)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white/90 hover:bg-white/10 transition"
                              title="Carte membre & QR code"
                            >
                              <QrCode size={13} />
                              <span className="hidden sm:inline">Carte QR</span>
                            </button>

                            {/* Fiche 360° (Modifier, Paiements, Présences, Supprimer) */}
                            <button
                              type="button"
                              onClick={() => setDrawerMember(member)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition"
                              title="Ouvrir la fiche complète (Historique, Modification)"
                            >
                              <Eye size={13} />
                              <span className="hidden md:inline">Fiche</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TIROIR FICHE MEMBRE 360° ───────────────────────────────── */}
      <MemberDetailsDrawer
        member={activeDrawerMember}
        payments={payments}
        attendances={attendances}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setDrawerMember(null)}
        onQuickCheckIn={async (id) => {
          await onQuickCheckIn(id);
        }}
        onOpenBadge={(m) => setBadgeMember(m)}
        onOpenPayment={(m) => onOpenPaymentForMember(m)}
        onEditMember={(m) => openEditModal(m)}
        onDeleteMember={onDeleteMember}
      />

      {/* ── MODAL NOUVEAU / MODIFIER MEMBRE ───────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-white/15 bg-[#121212] p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-lg font-black uppercase text-white">
                {editingMember ? "Modifier la fiche membre" : "Inscrire un nouveau membre"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fermer"
                className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Photo du membre (anti-fraude sur la carte et au pointage) */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <input
                  ref={memberPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />
                <div className="flex items-center gap-3">
                  {photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoUrl}
                      alt="Photo membre"
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover border-2 border-lime-400"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-dashed border-white/20 bg-black/50 text-white/40">
                      <Camera size={20} />
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold text-white">Photo sur la carte membre</p>
                    <p className="text-[11px] text-white/50">
                      Affichée sur sa carte et à l&apos;accueil lors du pointage
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => memberPhotoInputRef.current?.click()}
                    className="rounded-xl border border-lime-400/40 bg-lime-400/15 px-3 py-1.5 text-xs font-bold text-lime-300 hover:bg-lime-400 hover:text-black transition"
                  >
                    {photoUrl ? "Changer" : "Ajouter"}
                  </button>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(null)}
                      className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white/60 hover:text-red-400"
                    >
                      Retirer
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-white/70">
                    Nom et prénom complet *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex : Moussa Diop"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white placeholder-white/30 focus:border-lime-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-white/70">
                    Numéro de téléphone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+221 77 123 45 67"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white placeholder-white/30 focus:border-lime-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bloc regroupé : Formule + Durée + Calcul automatique des dates */}
              <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-white/75">
                    Formule d&apos;abonnement &amp; Durée
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => handlePlanSelect(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/80 px-4 py-2.5 text-xs font-semibold text-white focus:border-lime-400 focus:outline-none"
                  >
                    {PLAN_DURATION_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Choix rapide de durée intégré au même bloc */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-white/45 mr-1">
                    Durée :
                  </span>
                  {[
                    { m: 1, label: "1 mois" },
                    { m: 3, label: "3 mois" },
                    { m: 6, label: "6 mois" },
                    { m: 12, label: "12 mois" },
                  ].map(({ m, label }) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyDuration(m)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        durationMonths === m
                          ? "bg-lime-400 text-black"
                          : "border border-white/10 bg-white/5 text-white/75 hover:border-lime-400/50 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Résumé automatique des dates (sans obliger à saisir 2 champs) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-lime-400/25 bg-lime-400/5 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 text-lime-200">
                    <Calendar size={14} className="text-lime-400 shrink-0" />
                    <span>
                      Validité auto :{" "}
                      <strong className="text-white">{formatAdminDate(startDate)}</strong> →{" "}
                      <strong className="text-lime-300">{formatAdminDate(endDate)}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomDates((v) => !v)}
                    className="text-[11px] font-semibold text-white/60 underline hover:text-white"
                  >
                    {showCustomDates ? "Masquer les dates" : "Ajuster manuellement"}
                  </button>
                </div>

                {showCustomDates && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Date début
                      </label>
                      <input
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => {
                          const newStart = e.target.value;
                          setStartDate(newStart);
                          if (newStart) {
                            setEndDate(computeEndDateISO(newStart, durationMonths));
                          }
                        }}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-white focus:border-lime-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-white/60">
                        Date d&apos;expiration *
                      </label>
                      <input
                        type="date"
                        required
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-white focus:border-lime-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-white/70">
                  Notes / Remarques administratives (optionnel)
                </label>
                <textarea
                  rows={2}
                  placeholder="Objectif sportif, créneau préféré, remarque administrative..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2 text-xs text-white placeholder-white/30 focus:border-lime-400 focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-amber-300/80">
                  Conformité CDP (Art. 20 Loi 2008-12) : ne jamais saisir d&apos;informations médicales ou de santé.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold text-white/70 hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-lime-400 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:bg-lime-300 disabled:opacity-50"
                >
                  {saving ? "Enregistrement..." : editingMember ? "Mettre à jour" : "Inscrire"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Badge & QR Code Modal */}
      {badgeMember && (
        <MemberBadgeCardModal
          member={badgeMember}
          onClose={() => setBadgeMember(null)}
          onMemberUpdated={(updated) => {
            setBadgeMember(updated);
            void onRefreshLeads();
          }}
        />
      )}

      {/* Centre de Tirage Planche A4 & Pack ZIP Imprimeur */}
      {isPrintCenterOpen && (
        <MemberCardsPrintModal
          isOpen={isPrintCenterOpen}
          members={members}
          initialSelectedIds={selectedCardIds}
          onClose={() => setIsPrintCenterOpen(false)}
        />
      )}
    </div>
  );
}
