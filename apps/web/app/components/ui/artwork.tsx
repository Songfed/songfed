import { MusicNote } from "@phosphor-icons/react";
import { useState } from "react";

import { type Art, hueVars } from "~/lib/cover";

/** A picture, or a soft gradient in the track's own colour with a note on it. */
export function Artwork({ art, size, eager }: { art: Art; size?: number; eager?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const style = size ? { width: size } : undefined;

  if (art.parts) {
    return (
      <span className="artwork is-set" style={style}>
        {art.parts.map((p) => (
          <Artwork key={p.id} art={{ src: p.artworkUrl, seed: p.title }} />
        ))}
      </span>
    );
  }

  if (art.src && broken !== art.src) {
    return (
      <span className="artwork" style={style}>
        <img
          src={art.src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          width={size ?? 340}
          height={size ?? 340}
          onError={() => setBroken(art.src)}
        />
      </span>
    );
  }

  return (
    <span className="artwork is-drawn" style={{ ...style, ...hueVars(art.seed) }}>
      <MusicNote weight="fill" aria-hidden="true" />
    </span>
  );
}

/** What stands behind a hero: the artwork blurred until only its colours are left, or the gradient's own colours. */
export const HeroBackground = ({ src, seed }: { src: string | null; seed: string }) =>
  src ? (
    <div
      className="hero-bg"
      style={{ backgroundImage: `url("${src.replace(/"/g, "%22")}")` }}
      aria-hidden="true"
    />
  ) : (
    <div className="hero-bg is-drawn" style={hueVars(seed)} aria-hidden="true" />
  );
