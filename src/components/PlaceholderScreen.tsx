import React from 'react';
import { ArrowLeft, Clock } from 'lucide-react';
import { Button, Card } from './ui';

interface PlaceholderScreenProps {
  title: string;
  onBackHome: () => void;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({
  title,
  onBackHome,
}) => {
  return (
    <Card
      as="section"
      aria-labelledby="placeholder-heading"
      className="mx-auto max-w-xl px-6 py-12 text-center"
      padding="none"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
        <Clock className="h-7 w-7" aria-hidden="true" />
      </div>

      <p className="mt-5 text-[11px] font-extrabold uppercase tracking-widest text-muted">
        {title}
      </p>
      <h2
        id="placeholder-heading"
        className="mt-2 font-display text-2xl font-extrabold text-ink"
      >
        Segera hadir
      </h2>

      <Button
        variant="primary"
        size="lg"
        onClick={onBackHome}
        className="mt-7"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Kembali ke Beranda</span>
      </Button>
    </Card>
  );
};
