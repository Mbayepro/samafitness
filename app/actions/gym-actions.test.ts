import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { fetchGymDataAction, saveMemberAction } from "./gym-actions";
import * as adminAuth from "@/lib/auth/admin";

const GYM_DATA_PATH = path.join(process.cwd(), "data", "gym-data.json");
let initialGymDataSnapshot = "";

describe("gym-actions", () => {
  beforeAll(() => {
    if (fs.existsSync(GYM_DATA_PATH)) {
      initialGymDataSnapshot = fs.readFileSync(GYM_DATA_PATH, "utf-8");
    }
  });

  afterAll(() => {
    if (initialGymDataSnapshot) {
      fs.writeFileSync(GYM_DATA_PATH, initialGymDataSnapshot, "utf-8");
    }
  });
  it("bloque l'accès aux données gym si non authentifié", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockRejectedValueOnce(
      new adminAuth.AdminAuthError("Authentification requise.")
    );

    const res = await fetchGymDataAction();
    expect(res.success).toBe(false);
  });

  it("retourne les données de la salle si authentifié", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "super_admin",
      isDemo: false,
    });

    const res = await fetchGymDataAction();
    expect(res.success).toBe(true);
    if (res.success) {
      expect(Array.isArray(res.members)).toBe(true);
      expect(Array.isArray(res.payments)).toBe(true);
      expect(Array.isArray(res.attendances)).toBe(true);
      expect(res.stats).toBeDefined();
    }
  });

  it("rejette l'enregistrement d'un membre avec des données incomplètes", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "super_admin",
      isDemo: false,
    });

    const res = await saveMemberAction({
      full_name: "",
      phone: "123",
      plan_id: "muscu",
      start_date: "invalid",
      end_date: "invalid",
    });

    expect(res.success).toBe(false);
  });

  it("rejette le pointage par QR avec un jeton invalide ou introuvable", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "receptionist",
      isDemo: false,
    });

    const { checkInByQrTokenAction } = await import("./gym-actions");
    const res = await checkInByQrTokenAction("sfc_nonexistent_token_123456789");
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toMatch(/non reconnu|introuvable/i);
    }
  });

  it("rejette le pointage d'un membre expiré", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "receptionist",
      isDemo: false,
    });

    const { checkInByQrTokenAction } = await import("./gym-actions");
    // mem_demo_2 (Ousmane Kane Démo) a pour token sfc_demo_fictif_0002_000000000000 et est expiré
    const res = await checkInByQrTokenAction("sfc_demo_fictif_0002_000000000000");
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.isExpired).toBe(true);
      expect(res.error).toMatch(/expiré/i);
    }
  });

  it("régénère un nouveau jeton QR sécurisé de plus de 20 caractères", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "receptionist",
      isDemo: false,
    });

    const { regenerateMemberQrTokenAction } = await import("./gym-actions");
    const res = await regenerateMemberQrTokenAction("mem_demo_1");
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.member.qr_token).toBeDefined();
      expect(res.member.qr_token?.startsWith("sfc_")).toBe(true);
      expect((res.member.qr_token?.length || 0)).toBeGreaterThanOrEqual(20);
    }
  });

  it("inscrit un nouveau membre (même avec notes: null) et le retrouve immédiatement dans la liste", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "super_admin",
      isDemo: false,
    });

    const { deleteMemberAction } = await import("./gym-actions");
    const saveRes = await saveMemberAction({
      id: undefined,
      full_name: "Moussa Ndiaye Test",
      phone: "+221 77 888 99 00",
      plan_id: "mensuel",
      start_date: "2026-11-01",
      end_date: "2026-12-01",
      notes: null,
      qr_token: undefined,
    });

    expect(saveRes.success).toBe(true);
    if (saveRes.success) {
      expect(saveRes.member.full_name).toBe("Moussa Ndiaye Test");
      expect(saveRes.member.member_number).toBeGreaterThan(0);

      const listRes = await fetchGymDataAction();
      expect(listRes.success).toBe(true);
      if (listRes.success) {
        const found = listRes.members.find((m) => m.id === saveRes.member.id);
        expect(found).toBeDefined();
        expect(found?.full_name).toBe("Moussa Ndiaye Test");
      }

      await deleteMemberAction(saveRes.member.id);
    }
  });

  it("retrouve un membre par son numéro de téléphone (carte oubliée) et conserve sa photo anti-fraude", async () => {
    vi.spyOn(adminAuth, "requireAdmin").mockResolvedValue({
      email: "admin@sambafitness.sn",
      role: "super_admin",
      isDemo: false,
    });

    const { deleteMemberAction, lookupMembersForVerificationAction } = await import("./gym-actions");
    const samplePhoto = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";

    const saveRes = await saveMemberAction({
      full_name: "Fatou Dieng Photo",
      phone: "+221 77 432 10 98",
      plan_id: "trimestriel",
      start_date: "2026-12-01",
      end_date: "2027-03-01",
      photo_url: samplePhoto,
    });

    expect(saveRes.success).toBe(true);
    if (saveRes.success) {
      expect(saveRes.member.photo_url).toBe(samplePhoto);

      const lookupRes = await lookupMembersForVerificationAction("774321098");
      expect(lookupRes.success).toBe(true);
      if (lookupRes.success) {
        const found = lookupRes.matches.find((m) => m.id === saveRes.member.id);
        expect(found).toBeDefined();
        expect(found?.photo_url).toBe(samplePhoto);
      }

      await deleteMemberAction(saveRes.member.id);
    }
  });
});
