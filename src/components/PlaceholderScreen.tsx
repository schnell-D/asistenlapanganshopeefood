import React from 'react';
import { ArrowLeft, Clock } from 'lucide-react';

interface PlaceholderScreenProps {
  title: string;
  onBackHome: () => void;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({
  title,
  onBackHome,
}) => {
  return (
    <section
      aria-labelledby="placeholder-heading"
      className="mx-auto max-w-xl rounded-3xl border border-white/[0.08] bg-[#1A1A1A] px-6 py-12 text-center"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#111111] text-[#C6FF4A] border border-white/10">
        <Clock className="h-7 w-7" aria-hidden="true" />
      </div>

      <p className="mt-5 text-[11px] font-extrabold uppercase tracking-widest text-zinc-400">
        {title}
      </p>
      <h2
        id="placeholder-heading"
        className="mt-2 font-display text-2xl font-extrabold text-white"
      >
        Segera hadir
      </h2>

      <button
        type="button"
        onClick={onBackHome}
        className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Kembali ke Beranda</span>
      </button>
    </section>
  );
};
