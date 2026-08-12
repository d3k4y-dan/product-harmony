import { useEffect, useRef, useState } from 'react';
import { Modal } from './Dialog';

/**
 * Embedded document viewer — renders the printable HTML inside the app so no
 * browser pop-up is ever needed. Accepts either inline HTML or a URL.
 */
export function DocumentPreviewModal({
  title,
  subtitle,
  html,
  url,
  onClose,
}: {
  title: string;
  subtitle?: string;
  html?: string;
  url?: string;
  onClose: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(!html);

  useEffect(() => {
    if (html) setLoading(false);
  }, [html]);

  const print = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Close
          </button>
          <button className="btn-gold" onClick={print} disabled={loading}>
            Print
          </button>
        </>
      }
    >
      <div className="h-[70vh] w-full overflow-hidden rounded-md border border-brown-100 bg-white">
        {loading && <div className="p-6 text-sm text-brown-500">Loading document…</div>}
        <iframe
          ref={frame}
          title={title}
          className={`h-full w-full ${loading ? 'hidden' : ''}`}
          {...(html ? { srcDoc: html } : { src: url })}
          onLoad={() => setLoading(false)}
        />
      </div>
    </Modal>
  );
}
