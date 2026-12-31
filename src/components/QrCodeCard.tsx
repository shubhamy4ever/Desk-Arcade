import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Wifi } from 'lucide-react';

interface QrCodeCardProps {
  ips: string[];
  httpPort: number;
  selectedIp: string;
  onSelectIp: (ip: string) => void;
  shareUrl?: string;
  roomCode?: string;
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({
  ips,
  httpPort,
  selectedIp,
  onSelectIp,
  shareUrl,
  roomCode,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const joinUrl = shareUrl || `http://${selectedIp}:${httpPort}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      margin: 2,
      width: 220,
      color: {
        dark: '#1A1B26',
        light: '#FAF7F2',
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
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[#A3A7C0]">
        <Wifi className="h-3.5 w-3.5 text-[#34C77B]" />
        <span>
          {roomCode
            ? `Online Room Code: ${roomCode} (Works on iPhone & anywhere!)`
            : 'Scan to join on same Wi-Fi or Hotspot'}
        </span>
      </div>

      <div className="rounded-2xl bg-[#FAF7F2] p-2.5 shadow-lg">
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
        className="flex items-center gap-2 rounded-xl bg-[#181924] border border-white/[0.1] hover:border-white/[0.22] px-3.5 py-2 text-xs font-mono text-[#F5F6FA] transition cursor-pointer"
      >
        <span>{joinUrl}</span>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-[#34C77B]" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-[#A3A7C0]" />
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
                  ? 'border-[#FF6B4A]/70 bg-[#FF6B4A]/15 text-[#FFB4A2]'
                  : 'border-white/[0.1] bg-[#181924] text-[#A3A7C0] hover:text-white'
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
