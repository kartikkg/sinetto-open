import { ImageResponse } from "next/og";
import sharp from "sharp";
import { prisma } from "@/lib/db/client";
import { interOptions, posterData } from "@/lib/og-assets";

/** Link previews (Open Graph / Twitter cards) are 1200×630. */
export const OG_SIZE = { width: 1200, height: 630 };

const BRAND = "#faa819";
const INK = "#141414";

/** Posters ready to draw (see posterData): ones that didn't arrive in time are left out. */
export async function posterImages(paths: Array<string | null | undefined>): Promise<string[]> {
  return (await Promise.all(paths.map((p) => posterData(p)))).filter((src): src is string => !!src);
}

/**
 * An avatar the image renderer can draw: uploaded photos are WebP in the
 * database, which it can't read, so they're converted to a PNG data URL.
 */
export async function avatarSrc(user: { id: string; image: string | null }): Promise<string | null> {
  if (!user.image) return null;
  if (!user.image.startsWith("/api/avatars/")) return user.image;
  const avatar = await prisma.avatarImage.findUnique({ where: { userId: user.id }, select: { data: true } });
  if (!avatar) return null;
  const png = await sharp(avatar.data).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

function Frame({ children, footer }: { children: React.ReactNode; footer?: string }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: INK, color: "white", padding: "56px 64px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ display: "flex", flex: 1 }}>{children}</div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 24 }}>
        <span style={{ color: BRAND, fontSize: 40, fontWeight: 800, letterSpacing: -2 }}>SINETTO</span>
        {footer && <span style={{ color: "#a3a3a3", fontSize: 26 }}>{footer}</span>}
      </div>
    </div>
  );
}

/** Up to five posters, overlapping. `posters` are from posterImages. */
export function PosterRow({ posters }: { posters: string[] }) {
  return (
    <div style={{ display: "flex" }}>
      {posters.slice(0, 5).map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={src}
          width={170}
          height={255}
          alt=""
          style={{ borderRadius: 10, marginLeft: i === 0 ? 0 : -50, boxShadow: "12px 0 30px rgba(0,0,0,0.7)", objectFit: "cover" }}
        />
      ))}
    </div>
  );
}

export function Avatar({ src, name, size = 120 }: { src: string | null; name: string; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} width={size} height={size} alt="" style={{ borderRadius: size, objectFit: "cover" }} />;
  }
  return (
    <div style={{ width: size, height: size, borderRadius: size, background: "rgba(250,168,25,0.2)", color: BRAND, display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.45, fontWeight: 700 }}>
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export async function renderCard(content: React.ReactNode, footer?: string) {
  return new ImageResponse(<Frame footer={footer}>{content}</Frame>, { ...OG_SIZE, ...(await interOptions()) });
}

/** For anything private, gone, or not visible to the public: just the brand. */
export function genericCard() {
  return renderCard(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <span style={{ fontSize: 72, fontWeight: 700 }}>Track what you watch.</span>
      <span style={{ fontSize: 40, color: "#a3a3a3", marginTop: 16 }}>Lists, reviews and friends for film and TV fans.</span>
    </div>
  );
}
