import { describe, it, expect } from "vitest";
import {
  buildPrinterInstructionsText,
  computeCrc32,
  createStandardZipBlob,
  formatMemberSince,
  sanitizeFileSlug,
  type RenderedMemberCard,
} from "./member-card-renderer";

describe("member-card-renderer", () => {
  it("normalise proprement les noms de fichiers pour un imprimeur", () => {
    expect(sanitizeFileSlug("Moussa Édouard Diop")).toBe("MOUSSA-EDOUARD-DIOP");
  });

  it("formate correctement la date Membre depuis MM/AAAA", () => {
    expect(formatMemberSince("2026-12-17")).toBe("12/2026");
  });

  it("calcule un CRC-32 IEEE standard et génère une archive ZIP valide (signature PK)", async () => {
    const encoder = new TextEncoder();
    // Vecteur standard IEEE CRC32 : "123456789" -> 0xCBF43926
    expect(computeCrc32(encoder.encode("123456789"))).toBe(0xcbf43926);

    const zip = createStandardZipBlob([
      { path: "LISEZ-MOI.txt", data: encoder.encode("Bonjour Imprimeur") },
    ]);
    expect(zip.type).toBe("application/zip");
    const bytes = new Uint8Array(await zip.arrayBuffer());
    // Signature ZIP Local Header : PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
  });

  it("génère un bon de tirage clair avec format CR80 85,6 x 54 mm et liste des membres", () => {
    const sampleCards: RenderedMemberCard[] = [
      {
        member: {
          id: "mem_1",
          member_number: 1,
          full_name: "Mamadou Sy",
          phone: "+221 77 111 22 33",
          plan_id: "mensuel",
          start_date: "2026-12-01",
          end_date: "2027-01-01",
          status: "actif",
          created_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-01T10:00:00Z",
        },
        memberNumber: "SF-0001",
        safeFileBase: "SF-0001_MAMADOU-SY",
        dataUrl: "data:image/png;base64,",
        blob: new Blob([]),
      },
    ];

    const instructions = buildPrinterInstructionsText(sampleCards);
    expect(instructions).toContain("85,6 × 54 mm");
    expect(instructions).toContain("SF-0001 — Mamadou Sy");
    expect(instructions).toContain("cartes-pvc-unitaires-600dpi/");
    expect(instructions).toContain("planches-A4-decoupe-300dpi/");
  });
});
