import { publicUrl } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import brandAsset from "@/assets/fiorenzza-logo-lisa.png.asset.json";

/** Logo oficial; uma imagem enviada nas configurações continua tendo prioridade. */
export function BrandLogo({
  name = "Fiorenzza Beauty",
  logoPath,
  className,
}: {
  name?: string;
  logoPath?: string | null;
  className?: string;
}) {
  const logo = publicUrl("brand-identity", logoPath) || brandAsset.url;
  return (
    <img src={logo} alt={name} width={933} height={227}
      className={cn("h-auto w-48 max-w-full object-contain", className)} />
  );
}
