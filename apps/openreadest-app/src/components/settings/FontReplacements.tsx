import clsx from 'clsx';
import React, { useState } from 'react';
import { MdAdd, MdDelete, MdArrowBack } from 'react-icons/md';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useCustomFontStore } from '@/store/customFontStore';
import { saveViewSettings } from '@/helpers/settings';
import { FontReplacementRule } from '@/types/book';

interface FontReplacementsProps {
  bookKey: string;
  onBack: () => void;
  detectedMissingFonts?: string[];
}

export const FontReplacements: React.FC<FontReplacementsProps> = ({
  bookKey,
  onBack,
  detectedMissingFonts = [],
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { settings } = useSettingsStore();
  const { getViewSettings } = useReaderStore();
  const { getFontFamilies } = useCustomFontStore();

  const viewSettings = getViewSettings(bookKey) || settings.globalViewSettings;
  const [rules, setRules] = useState<FontReplacementRule[]>(
    viewSettings.fontReplacements || [],
  );

  const [isAdding, setIsAdding] = useState(false);
  const [originalFont, setOriginalFont] = useState('');
  const [replacementFont, setReplacementFont] = useState('');

  const availableReplacementFonts = [
    'WeRead-LanTingHei',
    'WeRead-SongTi',
    'WeRead-KaiTi',
    'WeRead-FangSong',
    'WeRead-YueSong',
    'LXGW WenKai GB Screen',
    'Source Han Serif CN',
    'Noto Sans SC',
    'SimSun',
    'SimHei',
    'KaiTi',
    'FangSong',
    'Microsoft YaHei',
    ...getFontFamilies(),
  ].filter((v, i, a) => a.indexOf(v) === i);

  const saveRules = (newRules: FontReplacementRule[]) => {
    setRules(newRules);
    saveViewSettings(envConfig, bookKey, 'fontReplacements', newRules);
  };

  const handleToggleRule = (id: string) => {
    const newRules = rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    saveRules(newRules);
  };

  const handleDeleteRule = (id: string) => {
    const newRules = rules.filter((r) => r.id !== id);
    saveRules(newRules);
  };

  const handleAddRule = () => {
    if (!originalFont.trim() || !replacementFont.trim()) return;
    const newRule: FontReplacementRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      originalFont: originalFont.trim(),
      replacementFont: replacementFont.trim(),
      enabled: true,
    };
    saveRules([...rules, newRule]);
    setOriginalFont('');
    setReplacementFont('');
    setIsAdding(false);
  };

  return (
    <div className='flex w-full flex-col gap-y-4'>
      {/* Header */}
      <div className='flex items-center justify-between border-b border-base-content/10 pb-2'>
        <button
          onClick={onBack}
          className='btn btn-ghost btn-sm flex items-center gap-1 -ms-2'
        >
          <MdArrowBack size={18} />
          <span>{_('Font Settings')}</span>
        </button>
        <span className='font-semibold text-sm'>{_('Font Replacement')}</span>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className='btn btn-ghost btn-sm btn-circle'
          title={_('Add Rule')}
        >
          <MdAdd size={20} className='text-primary' />
        </button>
      </div>

      {/* Description */}
      <div className='text-xs text-base-content/70'>
        {_('Replace missing or undesirable embedded fonts in books with your installed/custom fonts (MoonReader style).')}
      </div>

      {/* Detected Missing Fonts Quick Tags */}
      {detectedMissingFonts.length > 0 && (
        <div className='flex flex-col gap-1.5 p-2 rounded-lg bg-base-200/60'>
          <span className='text-xs font-medium text-warning'>
            {_('Detected Missing Fonts in Current Book:')}
          </span>
          <div className='flex flex-wrap gap-1.5'>
            {detectedMissingFonts.map((font) => (
              <button
                key={font}
                onClick={() => {
                  setOriginalFont(font);
                  setIsAdding(true);
                  if (!replacementFont && availableReplacementFonts.length > 0) {
                    setReplacementFont(availableReplacementFonts[0]!);
                  }
                }}
                className='badge badge-outline badge-sm hover:badge-primary cursor-pointer'
              >
                + {font}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Add New Rule Form */}
      {isAdding && (
        <div className='flex flex-col gap-3 p-3 rounded-lg border border-primary/30 bg-base-200/40'>
          <div className='text-xs font-semibold text-primary'>{_('New Replacement Rule')}</div>
          <div className='flex flex-col gap-1'>
            <label className='text-[11px] text-base-content/70'>{_('Original Book Font Name:')}</label>
            <input
              type='text'
              value={originalFont}
              onChange={(e) => setOriginalFont(e.target.value)}
              placeholder={_('e.g. 方正仿宋简体, FZDBSK--GBK1-0')}
              className='input input-bordered input-sm w-full'
            />
          </div>
          <div className='flex flex-col gap-1'>
            <label className='text-[11px] text-base-content/70'>{_('Replace With:')}</label>
            <select
              value={replacementFont}
              onChange={(e) => setReplacementFont(e.target.value)}
              className='select select-bordered select-sm w-full'
            >
              <option value=''>{_('Select a font...')}</option>
              {availableReplacementFonts.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className='flex justify-end gap-2 pt-1'>
            <button
              onClick={() => setIsAdding(false)}
              className='btn btn-ghost btn-xs'
            >
              {_('Cancel')}
            </button>
            <button
              onClick={handleAddRule}
              disabled={!originalFont.trim() || !replacementFont.trim()}
              className='btn btn-primary btn-xs'
            >
              {_('Save Rule')}
            </button>
          </div>
        </div>
      )}

      {/* Rules List */}
      <div className='flex flex-col gap-2'>
        {rules.length === 0 ? (
          <div className='py-6 text-center text-xs text-base-content/50'>
            {_('No font replacement rules added yet.')}
          </div>
        ) : (
          rules.map((rule) => (
            <div
              key={rule.id}
              className={clsx(
                'flex items-center justify-between p-2.5 rounded-lg border transition-all',
                rule.enabled
                  ? 'border-base-content/15 bg-base-100'
                  : 'border-base-content/5 bg-base-200/30 opacity-60',
              )}
            >
              <div className='flex flex-col min-w-0 flex-1 pe-2'>
                <div className='flex items-center gap-1.5 text-xs font-medium'>
                  <span className='truncate text-error/90'>{rule.originalFont}</span>
                  <span className='text-base-content/40'>➔</span>
                  <span className='truncate text-primary'>{rule.replacementFont}</span>
                </div>
              </div>
              <div className='flex items-center gap-2'>
                <input
                  type='checkbox'
                  className='toggle toggle-xs toggle-primary'
                  checked={rule.enabled}
                  onChange={() => handleToggleRule(rule.id)}
                  title={rule.enabled ? _('Enabled') : _('Disabled')}
                />
                <button
                  onClick={() => handleDeleteRule(rule.id)}
                  className='btn btn-ghost btn-xs btn-circle text-error/80 hover:text-error'
                  title={_('Delete Rule')}
                >
                  <MdDelete size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
