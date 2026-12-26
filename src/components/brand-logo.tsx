import { publicUrl } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Logotipo enviado nas configurações ou, na falta dele, o nome da loja composto em tipografia. */
export function BrandLogo({
  name = "Fiorenzza Beauty",
  logoPath,
  className,
}: {
  name?: string;
  logoPath?: string | null;
  className?: string;
}) {
  const logo = publicUrl("brand-identity", logoPath);
  if (logo)
    return (
      <img src={logo} alt={name} className={cn("h-11 w-auto max-w-48 object-contain", className)} />
    );
  const [first, ...rest] = name.split(" ");
  return (
    <span className={cn("inline-flex flex-col leading-none", className)}>
      <span className="font-display text-2xl tracking-tight">{first}</span>
      {rest.length > 0 && (
        <span className="mt-1 text-[0.625rem] font-medium uppercase tracking-[0.42em] text-gold">
          {rest.join(" ")}
        </span>
      )}
    </span>
  );
}
