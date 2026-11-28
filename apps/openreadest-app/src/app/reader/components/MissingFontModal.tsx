import React, { useEffect, useMemo, useState } from 'react';
import { MdClose, MdFontDownload } from 'react-icons/md';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useCustomFontStore } from '@/store/customFontStore';
import { eventDispatcher } from '@/utils/event';
import { saveViewSettings } from '@/helpers/settings';
import { FontReplacementRule } from '@/types/book';

interface MissingFontModalProps {
  bookKey: string;
}

const CANDIDATE_SYSTEM_FONTS = [
  'Source Han Serif CN',
  '思源宋体',
  'Noto Serif CJK SC',
  'Songti SC',
  'SimSun',
  '宋体',
  'Source Han Sans CN',
  '思源黑体',
  'Noto Sans CJK SC',
  'PingFang SC',
  'Microsoft YaHei',
  '微软雅黑',
  'SimHei',
  '黑体',
  'LXGW WenKai GB Screen',
  '霞鹜文楷',
  'KaiTi',
  '楷体',
  'STKaiti',
  '华文楷体',
  'FangSong',
  '仿宋',
  'STFangsong',
  '华文仿宋',
];

const getSmartFallback = (fontName: string, available: string[]): string => {
  const lower = fontName.toLowerCase();
  if (lower.includes('仿宋') || lower.includes('fangsong') || lower.includes('fzfs')) {
    const match = available.find(
      (f) => f.includes('仿宋') || f.toLowerCase().includes('fangsong'),
    );
    if (match) return match;
    return 'serif';
  }
  if (lower.includes('楷') || lower.includes('kai') || lower.includes('fzkt')) {
    const match = available.find(
      (f) => f.includes('楷') || f.toLowerCase().includes('kai'),
    );
    if (match) return match;
    return 'serif';
  }
  if (lower.includes('宋') || lower.includes('song') || lower.includes('ming')) {
    const match = available.find(
      (f) =>
        f.includes('宋') ||
        f.toLowerCase().includes('song') ||
        f.toLowerCase().includes('serif'),
    );
    if (match) return match;
    return 'serif';
  }
  if (lower.includes('黑') || lower.includes('hei') || lower.includes('sans')) {
    const match = available.find(
      (f) =>
        f.includes('黑') ||
        f.toLowerCase().includes('sans') ||
        f.includes('YaHei') ||
        f.includes('PingFang'),
    );
    if (match) return match;
    return 'sans-serif';
  }
  return available[0] || 'serif';
};

export const MissingFontModal: React.FC<MissingFontModalProps> = ({ bookKey }) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { settings } = useSettingsStore();
  const { getViewSettings } = useReaderStore();
  const { getFontFamilies } = useCustomFontStore();

  const [missingFonts, setMissingFonts] = useState<string[]>([]);
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [isOpen, setIsOpen] = useState(false);
  const [dismissedFonts, setDismissedFonts] = useState<Set<string>>(new Set());

  // Discover which fonts actually exist on the device/browser
  const availableFonts = useMemo(() => {
    const verifiedLocal: string[] = [];
    if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.check === 'function') {
      CANDIDATE_SYSTEM_FONTS.forEach((font) => {
        try {
          if (document.fonts.check(`16px "${font}"`)) {
            verifiedLocal.push(font);
          }
        } catch {}
      });
    }

    const customUserFonts = getFontFamilies();
    const result = [
      ...customUserFonts,
      ...verifiedLocal,
      'serif',
      'sans-serif',
      'monospace',
    ].filter((v, i, a) => a.indexOf(v) === i);

    return result;
  }, [getFontFamilies]);

  useEffect(() => {
    const handleMissingFonts = (event: CustomEvent) => {
      const { bookKey: eventBookKey, missingFonts: detected } = event.detail;
      if (eventBookKey !== bookKey || !detected || detected.length === 0) return;

      const viewSettings = getViewSettings(bookKey) || settings.globalViewSettings;
      const existingRules = new Set(
        (viewSettings.fontReplacements || [])
          .filter((r) => r.enabled)
          .map((r) => r.originalFont.toLowerCase()),
      );

      const unhandled = detected.filter(
        (f: string) => !existingRules.has(f.toLowerCase()) && !dismissedFonts.has(f.toLowerCase()),
      );

      if (unhandled.length > 0) {
        setMissingFonts(unhandled);
        const initialMap: Record<string, string> = {};
        unhandled.forEach((f: string) => {
          const validOptions = availableFonts.filter((opt) => opt.toLowerCase() !== f.toLowerCase());
          initialMap[f] = getSmartFallback(f, validOptions);
        });
        setReplacements(initialMap);
        setIsOpen(true);
      }
    };

    eventDispatcher.on('missing-fonts-detected', handleMissingFonts);
    return () => {
      eventDispatcher.off('missing-fonts-detected', handleMissingFonts);
    };
  }, [bookKey, dismissedFonts, getViewSettings, settings.globalViewSettings, availableFonts]);

  if (!isOpen || missingFonts.length === 0) return null;

  const handleApply = () => {
    const viewSettings = getViewSettings(bookKey) || settings.globalViewSettings;
    const currentRules = viewSettings.fontReplacements || [];

    const newRules: FontReplacementRule[] = [...currentRules];
    Object.entries(replacements).forEach(([orig, rep]) => {
      if (!rep) return;
      const existingIdx = newRules.findIndex(
        (r) => r.originalFont.toLowerCase() === orig.toLowerCase(),
      );
      if (existingIdx !== -1) {
        newRules[existingIdx] = {
          ...newRules[existingIdx]!,
          replacementFont: rep,
          enabled: true,
        };
      } else {
        newRules.push({
          id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          originalFont: orig,
          replacementFont: rep,
          enabled: true,
        });
      }
    });

    saveViewSettings(envConfig, bookKey, 'fontReplacements', newRules);
    setIsOpen(false);
  };

  const handleDismiss = () => {
    setDismissedFonts((prev) => {
      const next = new Set(prev);
      missingFonts.forEach((f) => next.add(f.toLowerCase()));
      return next;
    });
    setIsOpen(false);
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs'>
      <div className='flex w-full max-w-md flex-col gap-4 rounded-2xl bg-base-100 p-5 shadow-2xl border border-base-content/10 animate-in fade-in zoom-in-95 duration-200'>
        {/* Header */}
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-2 text-warning'>
            <MdFontDownload size={22} />
            <h3 className='font-bold text-base text-base-content'>
              {_('Missing Fonts Detected')}
            </h3>
          </div>
          <button
            onClick={handleDismiss}
            className='btn btn-ghost btn-xs btn-circle'
          >
            <MdClose size={18} />
          </button>
        </div>

        {/* Description */}
        <p className='text-xs text-base-content/70 leading-relaxed'>
          {_(
            'The current book uses fonts that are not installed on your device. Please select which installed font to use as replacement (MoonReader style):',
          )}
        </p>

        {/* Font Mappings List */}
        <div className='flex flex-col gap-3 max-h-60 overflow-y-auto pe-1'>
          {missingFonts.map((font) => {
            const fontOptions = availableFonts.filter((f) => f.toLowerCase() !== font.toLowerCase());
            return (
              <div
                key={font}
                className='flex flex-col gap-1.5 p-3 rounded-xl bg-base-200/50 border border-base-content/5'
              >
                <div className='flex items-center justify-between text-xs font-semibold'>
                  <span className='text-error/90 truncate' title={font}>
                    {font}
                  </span>
                  <span className='text-base-content/40 text-[11px] font-normal'>
                    {_('Missing')}
                  </span>
                </div>
                <div className='flex items-center gap-2 pt-1'>
                  <span className='text-xs text-base-content/60 shrink-0'>{_('Replace with:')}</span>
                  <select
                    value={replacements[font] || fontOptions[0] || 'serif'}
                    onChange={(e) =>
                      setReplacements((prev) => ({
                        ...prev,
                        [font]: e.target.value,
                      }))
                    }
                    className='select select-bordered select-xs w-full flex-1'
                  >
                    {fontOptions.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className='flex items-center justify-end gap-2 pt-2 border-t border-base-content/10'>
          <button
            onClick={handleDismiss}
            className='btn btn-ghost btn-sm text-xs'
          >
            {_('Ignore')}
          </button>
          <button
            onClick={handleApply}
            className='btn btn-primary btn-sm text-xs px-4'
          >
            {_('Apply Replacement')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MissingFontModal;
