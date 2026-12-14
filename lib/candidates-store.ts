import { createClient, createAdminServiceClient } from "@/lib/supabase/server";
import { createJsonFileStore, mergeById, runSupabase } from "@/lib/sync-store";
import { logger } from "@/lib/logger";
import type { JobPosition } from "@/lib/validations/gym";
import { JOB_POSITION_LABELS } from "@/lib/validations/gym";

export type CandidateStatus = "nouveau" | "contacte" | "entretien" | "retenu" | "refuse";

export interface Candidate {
  id: string;
  full_name: string;
  phone: string;
  whatsapp?: string | null;
  email?: string | null;
  position: JobPosition;
  position_label: string;
  city: string;
  experience: string;
  availability: string;
  message?: string | null;
  cv_url?: string | null;
  cv_filename?: string | null;
  has_cv?: boolean;
  status: CandidateStatus;
  notes?: string | null;
  created_at: string;
  updated_at?: string;
}

const CV_STORAGE_BUCKET = "candidate-cvs";
const CV_STORAGE_PREFIX = "storage:";

/**
 * Téléverse le fichier CV dans un bucket privé Supabase Storage si SUPABASE_SERVICE_ROLE_KEY
 * est disponible, afin de ne pas alourdir la base de données PostgreSQL.
 */
export async function uploadCandidateCvToStorage(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<string | null> {
  const adminSupabase = createAdminServiceClient();
  if (!adminSupabase) return null;

  try {
    const { data: buckets } = await adminSupabase.storage.listBuckets();
    const exists = buckets?.some((b) => b.name === CV_STORAGE_BUCKET);
    if (!exists) {
      await adminSupabase.storage.createBucket(CV_STORAGE_BUCKET, {
        public: false,
        fileSizeLimit: 4 * 1024 * 1024,
      });
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `${new Date().getFullYear()}/${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}_${safeName}`;

    const { error } = await adminSupabase.storage
      .from(CV_STORAGE_BUCKET)
      .upload(objectPath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      logger.warn({ error }, "Échec upload CV vers Supabase Storage, repli base64");
      return null;
    }

    return `${CV_STORAGE_PREFIX}${objectPath}`;
  } catch (err) {
    logger.warn({ err }, "Erreur Supabase Storage CV, repli base64");
    return null;
  }
}

const candidatesFileStore = createJsonFileStore<Candidate[]>({
  relativePath: "data/candidates.json",
  empty: [],
});

const CANDIDATE_LEAD_PREFIX = "CANDIDATURE::";

function parseCandidateFromLead(row: {
  id: string;
  name: string;
  phone: string;
  club: string;
  message?: string | null;
  created_at: string;
}): Candidate | null {
  if (!row.club?.startsWith(CANDIDATE_LEAD_PREFIX)) return null;
  if (row.message) {
    try {
      const parsed = JSON.parse(row.message) as Candidate;
      if (parsed && parsed.full_name && parsed.position) {
        return {
          ...parsed,
          id: row.id,
          created_at: parsed.created_at || row.created_at,
        };
      }
    } catch {
      // Ignorer si ce n'est pas du JSON valide
    }
  }
  const pos = (row.club.replace(CANDIDATE_LEAD_PREFIX, "") || "coach") as JobPosition;
  return {
    id: row.id,
    full_name: row.name,
    phone: row.phone,
    position: pos,
    position_label: JOB_POSITION_LABELS[pos] || pos,
    city: "Ndioum",
    experience: "Non précisé",
    availability: "Immédiate",
    message: row.message || null,
    status: "nouveau",
    created_at: row.created_at,
  };
}

function toLightweightCandidate(c: Candidate): Candidate {
  return {
    ...c,
    has_cv: Boolean(c.has_cv || c.cv_filename || c.cv_url),
    cv_url: null,
  };
}

export async function getCandidates(): Promise<Candidate[]> {
  const localCandidates = candidatesFileStore.read();

  const remoteCandidates = await runSupabase("getCandidates", async () => {
    const supabase = await createClient();
    const [{ data: jobApps, error: jobErr }, { data: leadRows }] = await Promise.all([
      supabase
        .from("job_applications")
        .select(
          "id, full_name, phone, whatsapp, email, position, position_label, city, experience, availability, message, cv_filename, status, notes, created_at, updated_at"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("leads")
        .select("*")
        .like("club", `${CANDIDATE_LEAD_PREFIX}%`)
        .order("created_at", { ascending: false }),
    ]);

    const fromJobTable: Candidate[] =
      !jobErr && Array.isArray(jobApps)
        ? (jobApps as Candidate[]).map(toLightweightCandidate)
        : [];
    const fromLeadsFallback: Candidate[] = Array.isArray(leadRows)
      ? leadRows
          .map(parseCandidateFromLead)
          .filter((c): c is Candidate => c !== null)
          .map(toLightweightCandidate)
      : [];

    if (jobErr && !Array.isArray(leadRows)) return null;
    return mergeById(fromJobTable, fromLeadsFallback);
  });

  const all = remoteCandidates
    ? mergeById(remoteCandidates, localCandidates.map(toLightweightCandidate))
    : localCandidates.map(toLightweightCandidate);

  return all.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/**
 * Récupère à la demande le CV d'un seul candidat (URL signée Supabase Storage ou data URL)
 * afin d'éviter de charger tous les CV lors de l'ouverture du tableau de bord Admin.
 */
export async function getCandidateCvById(
  id: string
): Promise<{ cv_url: string; cv_filename: string } | null> {
  let rawUrl: string | null | undefined = null;
  let filename: string | null | undefined = null;

  const remote = await runSupabase("getCandidateCvById", async () => {
    const supabase = await createClient();
    const { data: jobRow, error } = await supabase
      .from("job_applications")
      .select("cv_url, cv_filename, full_name")
      .eq("id", id)
      .maybeSingle();

    if (!error && jobRow?.cv_url) {
      return {
        cv_url: jobRow.cv_url as string,
        cv_filename: (jobRow.cv_filename as string) || `cv_${jobRow.full_name || id}.pdf`,
      };
    }

    const { data: leadRow } = await supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (leadRow) {
      const parsed = parseCandidateFromLead(leadRow);
      if (parsed?.cv_url) {
        return {
          cv_url: parsed.cv_url,
          cv_filename: parsed.cv_filename || `cv_${parsed.full_name}.pdf`,
        };
      }
    }
    return null;
  });

  if (remote) {
    rawUrl = remote.cv_url;
    filename = remote.cv_filename;
  } else {
    const localFound = candidatesFileStore.read().find((c) => c.id === id);
    if (localFound?.cv_url) {
      rawUrl = localFound.cv_url;
      filename = localFound.cv_filename || `cv_${localFound.full_name}.pdf`;
    }
  }

  if (!rawUrl) return null;

  if (rawUrl.startsWith(CV_STORAGE_PREFIX)) {
    const objectPath = rawUrl.slice(CV_STORAGE_PREFIX.length);
    const adminSupabase = createAdminServiceClient();
    if (adminSupabase) {
      const { data: signed } = await adminSupabase.storage
        .from(CV_STORAGE_BUCKET)
        .createSignedUrl(objectPath, 300, {
          download: filename || true,
        });
      if (signed?.signedUrl) {
        return {
          cv_url: signed.signedUrl,
          cv_filename: filename || "cv_candidat.pdf",
        };
      }
    }
    return null;
  }

  return {
    cv_url: rawUrl,
    cv_filename: filename || "cv_candidat.pdf",
  };
}

export async function saveCandidate(
  input: Omit<Candidate, "id" | "position_label" | "status" | "created_at"> & {
    id?: string;
    status?: CandidateStatus;
  }
): Promise<Candidate> {
  const positionLabel = JOB_POSITION_LABELS[input.position] || input.position;
  const newCandidate: Candidate = {
    id: input.id || `cand_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    full_name: input.full_name,
    phone: input.phone,
    whatsapp: input.whatsapp || null,
    email: input.email || null,
    position: input.position,
    position_label: positionLabel,
    city: input.city,
    experience: input.experience,
    availability: input.availability,
    message: input.message || null,
    cv_url: input.cv_url || null,
    cv_filename: input.cv_filename || null,
    status: input.status || "nouveau",
    notes: null,
    created_at: new Date().toISOString(),
  };

  // 1. Sauvegarde locale
  const list = candidatesFileStore.read();
  list.unshift(newCandidate);
  candidatesFileStore.write(list);

  // 2. Sauvegarde Supabase si configuré (avec repli automatique sur public.leads si job_applications n'est pas encore créée)
  await runSupabase("saveCandidate", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("job_applications").insert([newCandidate]);
    if (error) {
      logger.warn(
        { error },
        "Table job_applications indisponible, repli automatique sur public.leads"
      );
      await supabase.from("leads").insert([
        {
          id: newCandidate.id,
          name: newCandidate.full_name,
          phone: newCandidate.phone,
          club: `${CANDIDATE_LEAD_PREFIX}${newCandidate.position}`,
          message: JSON.stringify(newCandidate),
          status: "nouveau",
          created_at: newCandidate.created_at,
        },
      ]);
    }
    return true;
  });

  logger.info(
    { candidateId: newCandidate.id, position: newCandidate.position },
    "Nouvelle candidature enregistrée"
  );
  return newCandidate;
}

export async function updateCandidateStatus(
  id: string,
  status: CandidateStatus
): Promise<boolean> {
  const now = new Date().toISOString();
  const list = candidatesFileStore.read();
  const index = list.findIndex((c) => c.id === id);
  if (index !== -1) {
    list[index].status = status;
    list[index].updated_at = now;
    candidatesFileStore.write(list);
  }

  await runSupabase("updateCandidateStatus", async () => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("job_applications")
      .update({ status, updated_at: now })
      .eq("id", id);

    if (error) {
      const { data: leadRow } = await supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (leadRow) {
        const parsed = parseCandidateFromLead(leadRow);
        if (parsed) {
          parsed.status = status;
          parsed.updated_at = now;
          await supabase
            .from("leads")
            .update({ message: JSON.stringify(parsed) })
            .eq("id", id);
        }
      }
    }
    return true;
  });

  return true;
}

export async function updateCandidateNotes(
  id: string,
  notes: string
): Promise<boolean> {
  const now = new Date().toISOString();
  const list = candidatesFileStore.read();
  const index = list.findIndex((c) => c.id === id);
  if (index !== -1) {
    list[index].notes = notes;
    list[index].updated_at = now;
    candidatesFileStore.write(list);
  }

  await runSupabase("updateCandidateNotes", async () => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("job_applications")
      .update({ notes, updated_at: now })
      .eq("id", id);

    if (error) {
      const { data: leadRow } = await supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (leadRow) {
        const parsed = parseCandidateFromLead(leadRow);
        if (parsed) {
          parsed.notes = notes;
          parsed.updated_at = now;
          await supabase
            .from("leads")
            .update({ message: JSON.stringify(parsed) })
            .eq("id", id);
        }
      }
    }
    return true;
  });

  return true;
}

export async function deleteCandidate(id: string): Promise<boolean> {
  const list = candidatesFileStore.read();
  const localItem = list.find((c) => c.id === id);
  const filtered = list.filter((c) => c.id !== id);
  candidatesFileStore.write(filtered);

  await runSupabase("deleteCandidate", async () => {
    const supabase = await createClient();
    let storagePath: string | null =
      localItem?.cv_url?.startsWith(CV_STORAGE_PREFIX)
        ? localItem.cv_url.slice(CV_STORAGE_PREFIX.length)
        : null;

    if (!storagePath) {
      const { data: jobRow } = await supabase
        .from("job_applications")
        .select("cv_url")
        .eq("id", id)
        .maybeSingle();
      if (jobRow?.cv_url && String(jobRow.cv_url).startsWith(CV_STORAGE_PREFIX)) {
        storagePath = String(jobRow.cv_url).slice(CV_STORAGE_PREFIX.length);
      }
    }

    if (storagePath) {
      const adminSupabase = createAdminServiceClient();
      if (adminSupabase) {
        await adminSupabase.storage.from(CV_STORAGE_BUCKET).remove([storagePath]);
      }
    }

    await Promise.all([
      supabase.from("job_applications").delete().eq("id", id),
      supabase.from("leads").delete().eq("id", id),
    ]);
    return true;
  });

  return true;
}

