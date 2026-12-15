import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  type?: 'success' | 'error';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export const Toast: React.FC<ToastProps> = ({ toast }) => {
  const isError = toast?.type === 'error';

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-20 left-0 right-0 z-40 flex justify-center px-4"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            data-testid={isError ? 'toast-error' : 'toast-success'}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-xl sm:text-sm ${
              isError
                ? 'border-rose-500/50 bg-[#241215] text-rose-100'
                : 'border-[#C6FF4A]/40 bg-[#1A1A1A] text-white'
            }`}
          >
            {isError ? (
              <AlertCircle
                className="h-4 w-4 shrink-0 text-rose-400"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[#C6FF4A]"
                aria-hidden="true"
              />
            )}
            <span>{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
