import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createJsonFileStore, mergeById, runSupabase } from "@/lib/sync-store";
import { logger } from "@/lib/logger";

export type MemberStatus = "actif" | "expire_bientot" | "expire";
export type PaymentMethod = "Espèces" | "Wave" | "Orange Money";

export interface Member {
  id: string;
  member_number?: number | null;
  full_name: string;
  phone: string;
  plan_id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  status: MemberStatus;
  notes?: string | null;
  photo_url?: string | null;
  qr_token?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  member_id: string;
  amount_fcfa: number;
  method: PaymentMethod;
  period_start: string; // YYYY-MM-DD
  period_end: string;   // YYYY-MM-DD
  note?: string | null;
  recorded_by?: string | null;
  created_at: string;
  member_name?: string;
  member_phone?: string;
}

export interface Attendance {
  id: string;
  member_id: string;
  checked_in_at: string;
  recorded_by?: string | null;
  method: "manuel" | "qr_code";
  member_name?: string;
  member_phone?: string;
  member_status?: MemberStatus;
}

export type ExpenseCategory =
  | "loyer"
  | "electricite"
  | "eau_internet"
  | "salaires"
  | "materiel"
  | "maintenance"
  | "autre";

export interface Expense {
  id: string;
  amount_fcfa: number;
  category: ExpenseCategory;
  description?: string | null;
  paid_at: string; // YYYY-MM-DD
  created_by?: string | null;
  created_at: string; // ISO
  deleted_at?: string | null;
  deleted_by?: string | null;
}

export interface MonthFinancialSummary {
  monthKey: string;   // YYYY-MM
  monthLabel: string; // "Jan 26"
  revenue: number;
  expenses: number;
  net: number;
}

export interface GymStats {
  activeMembers: number;
  expiringSoonMembers: number;
  expiredMembers: number;
  totalMembers: number;
  todayAttendances: number;
  weekAttendances: number;
  monthRevenueFcfa: number;
  monthExpensesFcfa: number;
  monthNetFcfa: number;
  history6Months: MonthFinancialSummary[];
}

interface LocalGymData {
  members: Member[];
  payments: Payment[];
  attendances: Attendance[];
}

const gymFile = createJsonFileStore<LocalGymData>({
  relativePath: "data/gym-data.json",
  empty: { members: [], payments: [], attendances: [] },
  seed: getInitialLocalData,
});

// Calcul automatique du statut selon la date de fin
export function computeMemberStatus(endDateStr: string): MemberStatus {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [y, m, d] = endDateStr.split("-").map(Number);
  const endDate = new Date(y, (m || 1) - 1, d || 1);
  endDate.setHours(0, 0, 0, 0);

  const diffTime = endDate.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "expire";
  if (diffDays <= 7) return "expire_bientot";
  return "actif";
}

/**
 * Génère un jeton QR opaque cryptographique (préfixé sfc_ + 32 caractères hexadécimaux).
 * Conforme à 'sfc_' || replace(gen_random_uuid()::text, '-', '')
 */
export function generateSecureQrToken(): string {
  return "sfc_" + randomUUID().replace(/-/g, "");
}

/**
 * Formate le numéro de membre court au format SF-0001 (stable, jamais recalculé).
 */
export function formatMemberNumber(num?: number | null, fallbackId?: string): string {
  if (typeof num === "number" && num > 0) {
    return `SF-${String(num).padStart(4, "0")}`;
  }
  if (fallbackId && fallbackId.startsWith("mem_demo_")) {
    const digit = fallbackId.replace("mem_demo_", "");
    return `SF-${digit.padStart(4, "0")}`;
  }
  return "SF-0000";
}

/**
 * Retourne la date au format YYYY-MM-DD dans le fuseau horaire de la salle (Africa/Dakar).
 */
export function getDakarDate(d: Date | string = new Date()): string {
  const dateObj = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dakar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dateObj);
}

/**
 * Retourne l'heure au format HH:MM dans le fuseau horaire de la salle (Africa/Dakar).
 */
export function getDakarTime(d: Date | string = new Date()): string {
  const dateObj = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("fr-SN", {
    timeZone: "Africa/Dakar",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dateObj);
}

export interface AttendanceErrorMeta {
  isExpired?: boolean;
  isDuplicate?: boolean;
  memberId?: string;
  memberName?: string;
  memberPhotoUrl?: string | null;
  checkInTime?: string;
}

export class AttendanceError extends Error {
  isExpired?: boolean;
  isDuplicate?: boolean;
  memberId?: string;
  memberName?: string;
  memberPhotoUrl?: string | null;
  checkInTime?: string;

  constructor(message: string, meta?: AttendanceErrorMeta) {
    super(message);
    this.name = "AttendanceError";
    if (meta) {
      this.isExpired = meta.isExpired;
      this.isDuplicate = meta.isDuplicate;
      this.memberId = meta.memberId;
      this.memberName = meta.memberName;
      this.memberPhotoUrl = meta.memberPhotoUrl;
      this.checkInTime = meta.checkInTime;
    }
  }
}

function getInitialLocalData(): LocalGymData {
  const today = new Date();
  const formatDate = (date: Date) => date.toISOString().split("T")[0];

  const in20Days = new Date(today);
  in20Days.setDate(today.getDate() + 20);

  const in5Days = new Date(today);
  in5Days.setDate(today.getDate() + 5);

  const ago10Days = new Date(today);
  ago10Days.setDate(today.getDate() - 10);

  const ago40Days = new Date(today);
  ago40Days.setDate(today.getDate() - 40);

  const in330Days = new Date(today);
  in330Days.setDate(today.getDate() + 330);

  const members: Member[] = [
    {
      id: "mem_demo_1",
      full_name: "Amadou Ba",
      phone: "+221 76 345 67 89",
      plan_id: "mensuel",
      start_date: formatDate(ago10Days),
      end_date: formatDate(in20Days),
      status: "actif",
      notes: "Inscrit suite à sa visite au club.",
      qr_token: "qr_amadou_ba",
      created_at: new Date(Date.now() - 10 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "mem_demo_2",
      full_name: "Awa Diallo",
      phone: "+221 77 456 78 90",
      plan_id: "trimestriel",
      start_date: formatDate(new Date(Date.now() - 85 * 86400000)),
      end_date: formatDate(in5Days),
      status: "expire_bientot",
      notes: "Cardio & Musculation après-midi",
      qr_token: "qr_awa_diallo",
      created_at: new Date(Date.now() - 85 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "mem_demo_3",
      full_name: "Ousmane Kane",
      phone: "+221 78 567 89 01",
      plan_id: "mensuel",
      start_date: formatDate(ago40Days),
      end_date: formatDate(ago10Days),
      status: "expire",
      notes: "Relance Wave à effectuer",
      qr_token: "qr_ousmane_kane",
      created_at: new Date(Date.now() - 40 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "mem_demo_4",
      full_name: "Marieme Sy",
      phone: "+221 77 678 90 12",
      plan_id: "annuel",
      start_date: formatDate(ago10Days),
      end_date: formatDate(in330Days),
      status: "actif",
      notes: "Membre très assidue le matin",
      qr_token: "qr_marieme_sy",
      created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  const payments: Payment[] = [
    {
      id: "pay_demo_1",
      member_id: "mem_demo_1",
      amount_fcfa: 15000,
      method: "Wave",
      period_start: formatDate(ago10Days),
      period_end: formatDate(in20Days),
      note: "Paiement mensuel",
      recorded_by: "Samba Diop",
      created_at: new Date(Date.now() - 10 * 86400000).toISOString(),
      member_name: "Amadou Ba",
      member_phone: "+221 76 345 67 89",
    },
    {
      id: "pay_demo_2",
      member_id: "mem_demo_2",
      amount_fcfa: 40000,
      method: "Orange Money",
      period_start: formatDate(new Date(Date.now() - 85 * 86400000)),
      period_end: formatDate(in5Days),
      note: "Forfait 3 mois",
      recorded_by: "Samba Diop",
      created_at: new Date(Date.now() - 85 * 86400000).toISOString(),
      member_name: "Awa Diallo",
      member_phone: "+221 77 456 78 90",
    },
    {
      id: "pay_demo_3",
      member_id: "mem_demo_4",
      amount_fcfa: 150000,
      method: "Espèces",
      period_start: formatDate(ago10Days),
      period_end: formatDate(in330Days),
      note: "Abonnement annuel complet",
      recorded_by: "Samba Diop",
      created_at: new Date(Date.now() - 10 * 86400000).toISOString(),
      member_name: "Marieme Sy",
      member_phone: "+221 77 678 90 12",
    },
  ];

  const attendances: Attendance[] = [
    {
      id: "att_demo_1",
      member_id: "mem_demo_1",
      checked_in_at: new Date(Date.now() - 2 * 3600000).toISOString(),
      recorded_by: "Samba Diop",
      method: "manuel",
      member_name: "Amadou Ba",
      member_phone: "+221 76 345 67 89",
      member_status: "actif",
    },
    {
      id: "att_demo_2",
      member_id: "mem_demo_4",
      checked_in_at: new Date(Date.now() - 4 * 3600000).toISOString(),
      recorded_by: "Samba Diop",
      method: "manuel",
      member_name: "Marieme Sy",
      member_phone: "+221 77 678 90 12",
      member_status: "actif",
    },
  ];

  return { members, payments, attendances };
}

function readLocalGymData(): LocalGymData {
  return gymFile.read();
}

function writeLocalGymData(data: LocalGymData): void {
  gymFile.write(data);
}

const PHOTO_MARKER_REGEX = /\n?\[\[PHOTO_DATA:(data:image\/[^\]]+)\]\]$/;

function unpackMemberRecord(m: Member): Member {
  let cleanNotes = m.notes ?? null;
  let resolvedPhoto = m.photo_url ?? null;

  if (cleanNotes && cleanNotes.includes("[[PHOTO_DATA:")) {
    const match = cleanNotes.match(PHOTO_MARKER_REGEX);
    if (match) {
      if (!resolvedPhoto) {
        resolvedPhoto = match[1];
      }
      cleanNotes = cleanNotes.replace(PHOTO_MARKER_REGEX, "").trim() || null;
    }
  }

  return {
    ...m,
    notes: cleanNotes,
    photo_url: resolvedPhoto,
    status: computeMemberStatus(m.end_date),
  };
}

function packNotesWithFallbackPhoto(notes?: string | null, photoUrl?: string | null): string | null {
  const base = (notes || "").replace(PHOTO_MARKER_REGEX, "").trim();
  if (!photoUrl) return base || null;
  return base ? `${base}\n[[PHOTO_DATA:${photoUrl}]]` : `[[PHOTO_DATA:${photoUrl}]]`;
}

function normalizeSenegalDigits(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

// ─────────────────────────────────────────────────────────────
// MEMBRES
// ─────────────────────────────────────────────────────────────

export async function getMembers(): Promise<Member[]> {
  const localData = readLocalGymData();

  const remote = await runSupabase("getMembers", async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !Array.isArray(data)) return null;
    return data as Member[];
  });

  if (remote) {
    return mergeById(remote.map(unpackMemberRecord), localData.members.map(unpackMemberRecord)).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  return localData.members
    .map(unpackMemberRecord)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function saveMember(
  data: Omit<Member, "id" | "status" | "created_at" | "updated_at"> & { id?: string }
): Promise<Member> {
  const now = new Date().toISOString();
  const status = computeMemberStatus(data.end_date);
  const local = readLocalGymData();
  const allMembers = await getMembers();

  const existingIdx = data.id ? local.members.findIndex((m) => m.id === data.id) : -1;
  const existing = data.id
    ? allMembers.find((m) => m.id === data.id) ??
      (existingIdx !== -1 ? unpackMemberRecord(local.members[existingIdx]) : null)
    : null;

  // Numéro de membre stable (jamais recalculé, basé sur l'ensemble des membres distants + locaux)
  let memberNumber = existing?.member_number ?? data.member_number;
  if (!memberNumber) {
    const maxNum = allMembers.reduce((acc, m, idx) => {
      const demoMatch = m.id.match(/^mem_demo_(\d+)$/);
      const fallbackNum = demoMatch ? parseInt(demoMatch[1], 10) : idx + 1;
      return Math.max(acc, m.member_number || fallbackNum);
    }, 0);
    memberNumber = maxNum + 1;
  }

  // Jeton QR opaque sécurisé (au moins 20 caractères, préfixé sfc_)
  let qrToken = existing?.qr_token || data.qr_token;
  if (!qrToken || qrToken.length < 20 || qrToken.startsWith("qr_")) {
    qrToken = generateSecureQrToken();
  }

  const resolvedPhotoUrl =
    data.photo_url !== undefined ? data.photo_url || null : existing?.photo_url || null;

  let member: Member = {
    id: data.id || `mem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    member_number: memberNumber,
    full_name: data.full_name,
    phone: data.phone,
    plan_id: data.plan_id,
    start_date: data.start_date,
    end_date: data.end_date,
    status,
    notes: (data.notes || "").replace(PHOTO_MARKER_REGEX, "").trim() || null,
    photo_url: resolvedPhotoUrl,
    qr_token: qrToken,
    created_at: existing ? existing.created_at : now,
    updated_at: now,
  };

  if (existingIdx !== -1) {
    local.members[existingIdx] = member;
  } else {
    local.members.unshift(member);
  }
  writeLocalGymData(local);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const withoutMemberNumber: Partial<Member> = { ...member };
      delete withoutMemberNumber.member_number;

      const initialPayload = existing ? member : withoutMemberNumber;
      let { data: savedRow, error } = await supabase
        .from("members")
        .upsert(initialPayload)
        .select("*")
        .maybeSingle();

      // Repli si la colonne photo_url n'existe pas encore dans la table distante Supabase :
      // on embarque proprement la miniature dans notes afin qu'elle persiste sans migration SQL manuelle.
      if (error && error.message?.includes("photo_url")) {
        const memberNoPhotoCol: Partial<Member> = { ...member };
        delete memberNoPhotoCol.photo_url;
        const withoutNumNoPhotoCol: Partial<Member> = { ...withoutMemberNumber };
        delete withoutNumNoPhotoCol.photo_url;
        const packedNotes = packNotesWithFallbackPhoto(member.notes, member.photo_url);
        const fallbackPayload = existing
          ? { ...memberNoPhotoCol, notes: packedNotes }
          : { ...withoutNumNoPhotoCol, notes: packedNotes };

        const retryNoPhotoCol = await supabase
          .from("members")
          .upsert(fallbackPayload)
          .select("*")
          .maybeSingle();
        savedRow = retryNoPhotoCol.data;
        error = retryNoPhotoCol.error;

        if (error && !existing) {
          const retryWithNumNoPhoto = await supabase
            .from("members")
            .upsert({ ...memberNoPhotoCol, notes: packedNotes })
            .select("*")
            .maybeSingle();
          savedRow = retryWithNumNoPhoto.data;
          error = retryWithNumNoPhoto.error;
        }
      }

      // Repli 1 : conflit de séquence ou contrainte sur member_number -> on tente avec notre memberNumber calculé
      if (error && !existing) {
        const retryWithNum = await supabase
          .from("members")
          .upsert(member)
          .select("*")
          .maybeSingle();
        savedRow = retryWithNum.data;
        error = retryWithNum.error;
      }

      // Repli 2 : si la colonne member_number n'existe pas ou cause un conflit lors d'une édition
      if (error && existing) {
        const retryWithoutNum = await supabase
          .from("members")
          .upsert(withoutMemberNumber)
          .select("*")
          .maybeSingle();
        savedRow = retryWithoutNum.data;
        error = retryWithoutNum.error;
      }

      // Repli 3 : compatibilité si la table distante n'a pas encore la colonne qr_token
      if (error && error.message?.includes("qr_token")) {
        const minimalPayload: Partial<Member> = { ...withoutMemberNumber };
        delete minimalPayload.qr_token;
        delete minimalPayload.photo_url;
        const retryMinimal = await supabase
          .from("members")
          .upsert({
            ...minimalPayload,
            notes: packNotesWithFallbackPhoto(member.notes, member.photo_url),
          })
          .select("*")
          .maybeSingle();
        savedRow = retryMinimal.data;
        error = retryMinimal.error;
      }

      if (error) {
        logger.error({ error }, "Erreur upsert member Supabase");
        if (!gymFile.useLocalFile) {
          throw new Error(`Impossible d'enregistrer le membre : ${error.message}`);
        }
      } else if (savedRow) {
        member = unpackMemberRecord({
          ...member,
          ...(savedRow as Member),
        });
        const updatedLocalIdx = local.members.findIndex((m) => m.id === member.id);
        if (updatedLocalIdx !== -1) {
          local.members[updatedLocalIdx] = member;
          writeLocalGymData(local);
        }
      }
    } catch (err) {
      logger.warn({ err }, "Erreur upsert member Supabase");
      if (!gymFile.useLocalFile && err instanceof Error) {
        throw err;
      }
    }
  }

  return member;
}

export async function updateMemberPhoto(
  memberId: string,
  photoUrl: string | null
): Promise<Member> {
  const members = await getMembers();
  const existing = members.find((m) => m.id === memberId);
  if (!existing) {
    throw new Error("Membre introuvable.");
  }
  return saveMember({
    id: existing.id,
    member_number: existing.member_number,
    full_name: existing.full_name,
    phone: existing.phone,
    plan_id: existing.plan_id,
    start_date: existing.start_date,
    end_date: existing.end_date,
    notes: existing.notes || null,
    photo_url: photoUrl,
    qr_token: existing.qr_token,
  });
}

export async function regenerateMemberQrToken(memberId: string): Promise<Member> {
  const members = await getMembers();
  const member = members.find((m) => m.id === memberId);
  if (!member) {
    throw new Error("Membre introuvable.");
  }

  const newToken = generateSecureQrToken();
  const now = new Date().toISOString();
  const updated: Member = {
    ...member,
    qr_token: newToken,
    updated_at: now,
  };

  const local = readLocalGymData();
  const idx = local.members.findIndex((m) => m.id === memberId);
  if (idx !== -1) {
    local.members[idx] = updated;
    writeLocalGymData(local);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase
        .from("members")
        .update({ qr_token: newToken, updated_at: now })
        .eq("id", memberId);
    } catch (err) {
      logger.warn({ err }, "Erreur regenerateMemberQrToken Supabase");
    }
  }

  return updated;
}

export async function getMemberByQrToken(qrToken: string): Promise<Member | null> {
  const clean = qrToken.trim();
  if (!clean) return null;

  // Support recherche par code court SF-0001, jeton QR sfc_... ou numéro de téléphone
  const sfMatch = clean.match(/^SF-(\d+)$/i);
  const memberNumLookup = sfMatch ? parseInt(sfMatch[1], 10) : null;
  const phoneDigits = normalizeSenegalDigits(clean);
  const looksLikePhone = !clean.startsWith("sfc_") && !sfMatch && phoneDigits.length >= 7;

  if (isSupabaseConfigured() && !looksLikePhone) {
    try {
      const supabase = await createClient();
      const query = supabase.from("members").select("*");
      const { data, error } = memberNumLookup
        ? await query.eq("member_number", memberNumLookup).maybeSingle()
        : await query.eq("qr_token", clean).maybeSingle();

      if (!error && data) {
        return unpackMemberRecord(data as Member);
      }
    } catch (err) {
      logger.warn({ err }, "Erreur getMemberByQrToken Supabase");
    }
  }

  const allMembers = await getMembers();
  const found = allMembers.find((m) => {
    if (m.qr_token === clean || m.id === clean) return true;
    if (
      memberNumLookup &&
      formatMemberNumber(m.member_number, m.id).toUpperCase() === clean.toUpperCase()
    ) {
      return true;
    }
    if (looksLikePhone && normalizeSenegalDigits(m.phone) === phoneDigits) {
      return true;
    }
    return false;
  });
  return found ? unpackMemberRecord(found) : null;
}

/**
 * Recherche des membres par numéro de téléphone (complet ou partiel), N° SF-0001 ou nom
 * pour la vérification d'identité visuelle lorsque l'adhérent a oublié sa carte.
 */
export async function searchMembersForVerification(query: string): Promise<Member[]> {
  const clean = (query || "").trim();
  if (!clean) return [];
  const lower = clean.toLowerCase();
  const queryDigits = clean.replace(/\D/g, "");
  const normalized9 = normalizeSenegalDigits(clean);

  const allMembers = await getMembers();
  return allMembers
    .filter((m) => {
      if (m.qr_token === clean || m.id === clean) return true;
      const code = formatMemberNumber(m.member_number, m.id).toLowerCase();
      if (code === lower || code.includes(lower)) return true;
      if (queryDigits.length >= 4) {
        const mDigits = m.phone.replace(/\D/g, "");
        const mNorm9 = normalizeSenegalDigits(m.phone);
        if (normalized9.length === 9 && mNorm9 === normalized9) return true;
        if (mDigits.includes(queryDigits)) return true;
      }
      if (lower.length >= 2 && m.full_name.toLowerCase().includes(lower)) return true;
      return false;
    })
    .slice(0, 6);
}

export async function deleteMember(id: string): Promise<boolean> {
  const local = readLocalGymData();
  local.members = local.members.filter((m) => m.id !== id);
  local.payments = local.payments.filter((p) => p.member_id !== id);
  local.attendances = local.attendances.filter((a) => a.member_id !== id);
  writeLocalGymData(local);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.from("members").delete().eq("id", id);
      if (error && !gymFile.useLocalFile) {
        throw new Error(`Impossible de supprimer le membre : ${error.message}`);
      }
    } catch (err) {
      logger.warn({ err }, "Erreur delete member Supabase");
      if (!gymFile.useLocalFile && err instanceof Error) throw err;
    }
  }

  return true;
}

// ─────────────────────────────────────────────────────────────
// PAIEMENTS
// ─────────────────────────────────────────────────────────────

export async function getPayments(): Promise<Payment[]> {
  const local = readLocalGymData();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("payments")
        .select("*, members(full_name, phone)")
        .order("created_at", { ascending: false });

      if (!error && data && Array.isArray(data)) {
        const supabasePayments: Payment[] = data.map((p) => ({
          id: p.id,
          member_id: p.member_id,
          amount_fcfa: p.amount_fcfa,
          method: p.method,
          period_start: p.period_start,
          period_end: p.period_end,
          note: p.note,
          recorded_by: p.recorded_by,
          created_at: p.created_at,
          member_name: p.members?.full_name || "Membre",
          member_phone: p.members?.phone || "",
        }));
        return mergeById(supabasePayments, local.payments).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      }
    } catch (err) {
      logger.warn({ err }, "Erreur getPayments Supabase");
    }
  }

  return local.payments.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function recordPayment(
  data: Omit<Payment, "id" | "created_at"> & { autoExtend?: boolean }
): Promise<{ payment: Payment; updatedMember: Member | null }> {
  const now = new Date().toISOString();
  const payment: Payment = {
    id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    member_id: data.member_id,
    amount_fcfa: Number(data.amount_fcfa),
    method: data.method,
    period_start: data.period_start,
    period_end: data.period_end,
    note: data.note || null,
    recorded_by: data.recorded_by || "Admin",
    created_at: now,
    member_name: data.member_name,
    member_phone: data.member_phone,
  };

  // 1. Mise à jour de l'adhésion du membre (prolongation automatique)
  const members = await getMembers();
  let updatedMember: Member | null = null;
  const currentMember = members.find((m) => m.id === data.member_id);

  if (!currentMember) {
    throw new Error("Membre introuvable pour enregistrer ce paiement.");
  }

  // Si la période payée va plus loin que l'end_date actuelle, on prolonge
  const newEndDate =
    data.period_end > currentMember.end_date ? data.period_end : currentMember.end_date;
  const newStatus = computeMemberStatus(newEndDate);

  updatedMember = {
    ...currentMember,
    end_date: newEndDate,
    status: newStatus,
    updated_at: now,
  };

  payment.member_name = currentMember.full_name;
  payment.member_phone = currentMember.phone;

  // Sauvegarde membre local
  const local = readLocalGymData();
  const idx = local.members.findIndex((m) => m.id === currentMember.id);
  if (idx !== -1) {
    local.members[idx] = updatedMember;
  }
  local.payments.unshift(payment);
  writeLocalGymData(local);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const [payRes, memRes] = await Promise.all([
        supabase.from("payments").insert([{
          id: payment.id,
          member_id: payment.member_id,
          amount_fcfa: payment.amount_fcfa,
          method: payment.method,
          period_start: payment.period_start,
          period_end: payment.period_end,
          note: payment.note,
          recorded_by: payment.recorded_by,
          created_at: payment.created_at,
        }]),
        supabase.from("members").update({
          end_date: newEndDate,
          status: newStatus,
          updated_at: now,
        }).eq("id", currentMember.id),
      ]);
      if (payRes.error && !gymFile.useLocalFile) {
        throw new Error(`Impossible d'enregistrer le paiement : ${payRes.error.message}`);
      }
      if (memRes.error) {
        logger.warn({ error: memRes.error }, "Avertissement mise à jour date fin membre");
      }
    } catch (err) {
      logger.warn({ err }, "Erreur recordPayment Supabase");
      if (!gymFile.useLocalFile && err instanceof Error) throw err;
    }
  }

  return { payment, updatedMember };
}

// ─────────────────────────────────────────────────────────────
// PRÉSENCES (ATTENDANCES)
// ─────────────────────────────────────────────────────────────

export async function getAttendances(): Promise<Attendance[]> {
  const local = readLocalGymData();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("attendances")
        .select("*, members(full_name, phone, end_date)")
        .order("checked_in_at", { ascending: false })
        .limit(100);

      if (!error && data && Array.isArray(data)) {
        const supabaseAttendances = data.map((a) => ({
          id: a.id,
          member_id: a.member_id,
          checked_in_at: a.checked_in_at,
          recorded_by: a.recorded_by,
          method: a.method,
          member_name: a.members?.full_name || "Membre",
          member_phone: a.members?.phone || "",
          member_status: a.members?.end_date ? computeMemberStatus(a.members.end_date) : "actif",
        }));
        const supabaseIds = new Set(supabaseAttendances.map((a) => a.id));
        const nonDuplicateLocal = local.attendances.filter((a) => !supabaseIds.has(a.id));
        return [...supabaseAttendances, ...nonDuplicateLocal].sort(
          (a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime()
        );
      }
    } catch (err) {
      logger.warn({ err }, "Erreur getAttendances Supabase");
    }
  }

  return local.attendances.sort(
    (a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime()
  );
}

export async function recordAttendance(
  memberId: string,
  recordedBy = "Admin",
  method: "manuel" | "qr_code" = "manuel"
): Promise<{ attendance: Attendance; isExpired: boolean; memberName: string; member: Member }> {
  const members = await getMembers();
  const member = members.find((m) => m.id === memberId);
  if (!member) {
    throw new AttendanceError("Membre introuvable.");
  }

  // 1. Refus strict si l'abonnement est expiré
  if (member.status === "expire") {
    const [y, m, d] = (member.end_date || "").split("-");
    const formattedEnd = y && m && d ? `${d}/${m}/${y}` : member.end_date;
    throw new AttendanceError(
      `Accès refusé : l'abonnement de ${member.full_name} a expiré le ${formattedEnd}. Renouvellement requis avant tout accès.`,
      {
        isExpired: true,
        memberId: member.id,
        memberName: member.full_name,
        memberPhotoUrl: member.photo_url || null,
      }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const todayDakar = getDakarDate(now);

  // 2. Protection stricte contre le doublon du jour calendaire (Africa/Dakar)
  const existingAttendances = await getAttendances();
  const existingToday = existingAttendances.find(
    (a) => a.member_id === memberId && getDakarDate(a.checked_in_at) === todayDakar
  );

  if (existingToday) {
    const timeStr = getDakarTime(existingToday.checked_in_at);
    throw new AttendanceError(
      `Pointage refusé : ${member.full_name} a déjà été pointé aujourd'hui à ${timeStr}.`,
      {
        isDuplicate: true,
        memberId: member.id,
        memberName: member.full_name,
        memberPhotoUrl: member.photo_url || null,
        checkInTime: timeStr,
      }
    );
  }

  const attendance: Attendance = {
    id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    member_id: memberId,
    checked_in_at: nowIso,
    recorded_by: recordedBy,
    method,
    member_name: member.full_name,
    member_phone: member.phone,
    member_status: member.status,
  };

  const local = readLocalGymData();
  local.attendances.unshift(attendance);
  writeLocalGymData(local);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.from("attendances").insert([{
        id: attendance.id,
        member_id: attendance.member_id,
        checked_in_at: attendance.checked_in_at,
        recorded_by: attendance.recorded_by,
        method: attendance.method,
      }]);

      if (error && (error.code === "23505" || error.message?.includes("uq_attendances_member_dakar_day"))) {
        throw new AttendanceError(
          `Pointage refusé : ${member.full_name} a déjà été pointé aujourd'hui.`,
          {
            isDuplicate: true,
            memberId: member.id,
            memberName: member.full_name,
          }
        );
      }
    } catch (err) {
      if (err instanceof AttendanceError) throw err;
      logger.warn({ err }, "Erreur recordAttendance Supabase");
    }
  }

  return { attendance, isExpired: false, memberName: member.full_name, member };
}

// ─────────────────────────────────────────────────────────────
// DÉPENSES (EXPENSES) - SUPABASE UNIQUEMENT (PAS DE RECOURS JSON)
// ─────────────────────────────────────────────────────────────

export async function getExpenses(): Promise<Expense[]> {
  if (!isSupabaseConfigured()) {
    logger.warn("Tentative de chargement des dépenses alors que Supabase n'est pas configuré.");
    return [];
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .is("deleted_at", null)
    .order("paid_at", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    logger.error({ error }, "Erreur getExpenses Supabase");
    throw new Error(
      `Impossible de récupérer les dépenses depuis la base de données : ${error.message}`
    );
  }

  return (data || []) as Expense[];
}

export async function recordExpense(data: {
  amount_fcfa: number;
  category: ExpenseCategory;
  description?: string | null;
  paid_at: string;
  created_by?: string | null;
}): Promise<Expense> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Base de données Supabase non configurée. Impossible d'enregistrer la dépense."
    );
  }

  const id = `exp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  const supabase = await createClient();
  const { data: inserted, error } = await supabase
    .from("expenses")
    .insert([
      {
        id,
        amount_fcfa: data.amount_fcfa,
        category: data.category,
        description: data.description?.trim() || null,
        paid_at: data.paid_at,
        created_by: data.created_by || null,
        created_at: now,
      },
    ])
    .select()
    .single();

  if (error || !inserted) {
    logger.error({ error }, "Erreur recordExpense Supabase");
    throw new Error(
      `Échec de l'enregistrement de la dépense dans Supabase : ${error?.message || "Erreur inconnue"}`
    );
  }

  return inserted as Expense;
}

export async function softDeleteExpense(id: string, deletedBy: string): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Base de données Supabase non configurée. Impossible d'archiver la dépense."
    );
  }

  const now = new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase
    .from("expenses")
    .update({
      deleted_at: now,
      deleted_by: deletedBy,
    })
    .eq("id", id);

  if (error) {
    logger.error({ error }, "Erreur softDeleteExpense Supabase");
    throw new Error(`Échec de l'archivage de la dépense : ${error.message}`);
  }

  return true;
}

// ─────────────────────────────────────────────────────────────
// STATISTIQUES GYM (TABLEAU DE BORD)
// ─────────────────────────────────────────────────────────────

export function computeGymStatsFromData(
  members: Member[],
  payments: Payment[],
  attendances: Attendance[],
  expenses: Expense[] = []
): GymStats {
  const activeMembers = members.filter((m) => m.status === "actif").length;
  const expiringSoonMembers = members.filter((m) => m.status === "expire_bientot").length;
  const expiredMembers = members.filter((m) => m.status === "expire").length;

  const now = new Date();
  const todayDakar = getDakarDate(now);

  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const todayAttendances = attendances.filter(
    (a) => getDakarDate(a.checked_in_at) === todayDakar
  ).length;

  const weekAttendances = attendances.filter(
    (a) => new Date(a.checked_in_at) >= sevenDaysAgo
  ).length;

  // Calcul basé sur created_at pour être cohérent avec "Encaissé ce mois"
  const monthRevenueFcfa = payments
    .filter((p) => new Date(p.created_at) >= startOfMonth)
    .reduce((sum, p) => sum + (Number(p.amount_fcfa) || 0), 0);

  // Calcul des dépenses sur paid_at (date de paiement réelle) ou repli sur created_at
  const monthExpensesFcfa = expenses
    .filter((e) => {
      if (e.deleted_at) return false;
      if (e.paid_at && e.paid_at.startsWith(currentMonthPrefix)) return true;
      return !e.paid_at && new Date(e.created_at) >= startOfMonth;
    })
    .reduce((sum, e) => sum + (Number(e.amount_fcfa) || 0), 0);

  const monthNetFcfa = monthRevenueFcfa - monthExpensesFcfa;

  // Historique des 6 derniers mois (Revenus vs Dépenses)
  const monthNames = [
    "Jan",
    "Fév",
    "Mar",
    "Avr",
    "Mai",
    "Juin",
    "Juil",
    "Août",
    "Sep",
    "Oct",
    "Nov",
    "Déc",
  ];
  const history6Months: MonthFinancialSummary[] = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const mYear = d.getFullYear();
    const mMonth = d.getMonth();
    const nextM = new Date(mYear, mMonth + 1, 1);
    const monthKey = `${mYear}-${String(mMonth + 1).padStart(2, "0")}`;
    const monthLabel = `${monthNames[mMonth]} ${String(mYear).slice(2)}`;

    const rev = payments
      .filter((p) => {
        const pDate = new Date(p.created_at);
        return pDate >= d && pDate < nextM;
      })
      .reduce((sum, p) => sum + (Number(p.amount_fcfa) || 0), 0);

    const exp = expenses
      .filter((e) => {
        if (e.deleted_at) return false;
        if (e.paid_at) return e.paid_at.startsWith(monthKey);
        const eDate = new Date(e.created_at);
        return eDate >= d && eDate < nextM;
      })
      .reduce((sum, e) => sum + (Number(e.amount_fcfa) || 0), 0);

    return {
      monthKey,
      monthLabel,
      revenue: rev,
      expenses: exp,
      net: rev - exp,
    };
  });

  return {
    activeMembers,
    expiringSoonMembers,
    expiredMembers,
    totalMembers: members.length,
    todayAttendances,
    weekAttendances,
    monthRevenueFcfa,
    monthExpensesFcfa,
    monthNetFcfa,
    history6Months,
  };
}

export async function getGymStats(): Promise<GymStats> {
  let expenses: Expense[] = [];
  try {
    expenses = await getExpenses();
  } catch (err) {
    logger.warn({ err }, "Impossible de récupérer les dépenses pour les statistiques");
  }

  const [members, payments, attendances] = await Promise.all([
    getMembers(),
    getPayments(),
    getAttendances(),
  ]);

  return computeGymStatsFromData(members, payments, attendances, expenses);
}

