import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { publicUrl } from "@/lib/supabase";
import type { Banner } from "@/lib/types";
import { cn } from "@/lib/utils";

function Slide({ banner, first }: { banner: Banner; first: boolean }) {
  const desktop = publicUrl("banners", banner.desktop_path);
  const mobile = publicUrl("banners", banner.mobile_path);
  const content = (
    <picture>
      {mobile && <source media="(max-width: 767px)" srcSet={mobile} />}
      <img
        src={desktop}
        alt={banner.title ?? "Banner promocional"}
        loading={first ? "eager" : "lazy"}
        fetchPriority={first ? "high" : "auto"}
        className={cn(
          "w-full object-cover md:aspect-[12/5]",
          mobile ? "aspect-[4/5]" : "aspect-[12/5]",
        )}
      />
    </picture>
  );
  const external = banner.link_url?.startsWith("https://");
  return banner.link_url ? (
    <a
      href={banner.link_url}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="block"
    >
      {content}
    </a>
  ) : (
    content
  );
}

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [ref, api] = useEmblaCarousel({ loop: banners.length > 1 });
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    if (!api) return;
    const update = () => setSelected(api.selectedScrollSnap());
    api.on("select", update);
    return () => void api.off("select", update);
  }, [api]);
  const arrow =
    "absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center bg-ivory/90 hover:bg-ivory focus-visible:outline-2 focus-visible:outline-ring md:grid";
  return (
    <section aria-roledescription="carrossel" aria-label="Banners" className="relative">
      <div className="overflow-hidden" ref={ref}>
        <div className="flex">
          {banners.map((banner, i) => (
            <div key={banner.id} className="min-w-0 flex-[0_0_100%]">
              <Slide banner={banner} first={i === 0} />
            </div>
          ))}
        </div>
      </div>
      {banners.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Banner anterior"
            onClick={() => api?.scrollPrev()}
            className={cn(arrow, "left-4")}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Próximo banner"
            onClick={() => api?.scrollNext()}
            className={cn(arrow, "right-4")}
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="flex justify-center">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                aria-label={`Ir para o banner ${i + 1}`}
                aria-current={i === selected}
                onClick={() => api?.scrollTo(i)}
                className="grid h-8 w-9 place-items-center"
              >
                <span className={cn("h-0.5 w-7", i === selected ? "bg-ink" : "bg-beige")} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
