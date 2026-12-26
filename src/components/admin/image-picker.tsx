import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { validateFile } from "@/lib/images";
import { cn } from "@/lib/utils";

/** Escolha de um arquivo de imagem com pré-visualização. O envio fica a cargo de quem usa. */
export function ImagePicker({
  label,
  hint,
  currentUrl,
  file,
  onPick,
  className,
  accept = "image/jpeg,image/png,image/webp",
}: {
  label: string;
  hint?: string;
  currentUrl: string | undefined;
  file: File | null;
  onPick: (file: File) => void;
  className?: string;
  accept?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const src = preview ?? currentUrl;
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className={cn("grid place-items-center overflow-hidden border bg-muted", className)}>
        {src ? (
          <img src={src} alt="" className="size-full object-contain" />
        ) : (
          <ImagePlus className="size-6 text-beige" />
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        aria-label={label}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (!picked) return;
          const problem =
            picked.type.includes("icon") && accept.includes("icon") ? null : validateFile(picked);
          if (problem) toast.error(problem);
          else onPick(picked);
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2 h-9"
        onClick={() => input.current?.click()}
      >
        {src ? "Trocar imagem" : "Escolher imagem"}
      </Button>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
