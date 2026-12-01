import { ImageResponse } from "next/og";

export const alt =
  "SAMBA FITNESS Ndioum — Appel à candidatures du 1er au 20 décembre 2026 (Coach sportif, Gestionnaire, Secrétaire, Femme de ménage)";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  const positions = [
    "Coach sportif",
    "Gestionnaire",
    "Secrétaire / Accueil",
    "Femme de ménage",
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#08080a",
          backgroundImage:
            "radial-gradient(circle at 85% 18%, rgba(163, 230, 53, 0.22), transparent 45%), radial-gradient(circle at 12% 85%, rgba(251, 191, 36, 0.16), transparent 45%)",
          padding: "54px 64px",
          color: "#ffffff",
          fontFamily: "sans-serif",
          border: "2px solid rgba(163, 230, 53, 0.35)",
        }}
      >
        {/* Top bar: Brand + Official Date Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "48px",
                height: "48px",
                borderRadius: "14px",
                backgroundColor: "#a3e635",
                color: "#08080a",
                fontSize: "24px",
                fontWeight: 900,
              }}
            >
              SF
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontSize: "30px",
                  fontWeight: 900,
                  letterSpacing: "1px",
                }}
              >
                <span style={{ color: "#ffffff" }}>SAMBA</span>
                <span style={{ color: "#a3e635", marginLeft: "6px" }}>FITNESS</span>
              </div>
              <span
                style={{
                  fontSize: "14px",
                  color: "rgba(255,255,255,0.65)",
                  fontWeight: 600,
                  letterSpacing: "1.5px",
                  textTransform: "uppercase",
                }}
              >
                Salle de sport • Ndioum, Sénégal
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              backgroundColor: "rgba(251, 191, 36, 0.14)",
              border: "2px solid rgba(251, 191, 36, 0.55)",
              borderRadius: "999px",
              padding: "10px 22px",
              color: "#fcd34d",
              fontSize: "18px",
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            <span>Du 1er au 20 Décembre 2026</span>
          </div>
        </div>

        {/* Center headline + 4 positions */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "22px",
            marginTop: "10px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              alignSelf: "flex-start",
              backgroundColor: "rgba(163, 230, 53, 0.15)",
              border: "1px solid rgba(163, 230, 53, 0.45)",
              borderRadius: "8px",
              padding: "6px 16px",
              color: "#bef264",
              fontSize: "16px",
              fontWeight: 800,
              letterSpacing: "2px",
              textTransform: "uppercase",
            }}
          >
            Recrutement Officiel • 4 Postes à pourvoir
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "68px",
              fontWeight: 900,
              lineHeight: 1.04,
              letterSpacing: "-1px",
              textTransform: "uppercase",
            }}
          >
            <span>APPEL À CANDIDATURES</span>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "14px",
              marginTop: "6px",
            }}
          >
            {positions.map((label) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  backgroundColor: "rgba(255, 255, 255, 0.07)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  borderRadius: "14px",
                  padding: "12px 20px",
                  fontSize: "21px",
                  fontWeight: 700,
                  color: "#f4f4f5",
                }}
              >
                <div
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "999px",
                    backgroundColor: "#a3e635",
                  }}
                />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer CTA + Contact */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.14)",
            paddingTop: "24px",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            <span
              style={{
                fontSize: "18px",
                color: "rgba(255,255,255,0.85)",
                fontWeight: 700,
              }}
            >
              Route nationale, en face de la mairie • Ndioum
            </span>
            <span
              style={{
                fontSize: "16px",
                color: "rgba(255,255,255,0.55)",
                fontWeight: 600,
              }}
            >
              Tél : +221 78 957 35 53  •  sambafitness5@gmail.com
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: "#a3e635",
              color: "#08080a",
              borderRadius: "999px",
              padding: "14px 28px",
              fontSize: "19px",
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: "0.8px",
            }}
          >
            Postuler en ligne + CV →
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
