"use client";

import { useState, type CSSProperties } from "react";
import { cn, initials } from "@/lib/utils";

/**
 * Foto de perfil. Si no carga (enlace vencido, Google bloquea la imagen…), muestra las iniciales
 * en vez del ícono de imagen rota. `no-referrer` evita que Google rechace sus fotos de perfil.
 */
export function AvatarImg({
  src,
  name,
  style,
  className,
  fallbackClassName,
}: {
  src: string;
  name: string;
  style: CSSProperties;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <span title={name} style={style} className={fallbackClassName}>
        {initials(name)}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      title={name}
      style={style}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)}
    />
  );
}
