import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Wifi } from 'lucide-react';

interface QrCodeCardProps {
  ips: string[];
  httpPort: number;
  selectedIp: string;
  onSelectIp: (ip: string) => void;
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({
  ips,
  httpPort,
  selectedIp,
  onSelectIp,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const joinUrl = `http://${selectedIp}:${httpPort}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      margin: 2,
      width: 220,
      color: {
        dark: '#0B0E14',
        light: '#F8FAFC',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [joinUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors on non-HTTPS LAN origins
    }
  };

  return (
    <div className="glass-panel rounded-3xl p-4 flex flex-col items-center gap-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-300">
        <Wifi className="h-3.5 w-3.5" />
        <span>Scan to join on same Wi-Fi or Hotspot</span>
      </div>

      <div className="rounded-2xl bg-slate-50 p-2 shadow-[0_0_32px_rgba(34,211,238,0.18)]">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR Code for ${joinUrl}`}
            className="h-44 w-44 rounded-xl block"
          />
        ) : (
          <div className="h-44 w-44 rounded-xl bg-slate-200 animate-pulse" />
        )}
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="flex items-center gap-2 rounded-xl bg-slate-900/90 border border-slate-700/80 hover:border-cyan-400/50 px-3.5 py-2 text-xs font-mono text-slate-100 transition cursor-pointer"
      >
        <span>{joinUrl}</span>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-slate-400" />
        )}
      </button>

      {ips.length > 1 && (
        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
          {ips.map((ip) => (
            <button
              key={ip}
              type="button"
              onClick={() => onSelectIp(ip)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-mono border transition cursor-pointer ${
                ip === selectedIp
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700/70 bg-slate-900/50 text-slate-400 hover:text-slate-200'
              }`}
            >
              {ip}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

