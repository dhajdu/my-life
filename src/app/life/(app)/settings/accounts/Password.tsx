'use client';

import { useState } from 'react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import { revealPassword } from './actions';

const eyeClass = 'shrink-0 rounded p-1 text-muted hover:text-navy';

// A saved password: dots until the eye is tapped, then fetched and shown.
export function SavedPassword({ id }: { id: string }) {
  const [pw, setPw] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const toggle = async () => {
    if (pw !== null) return setPw(null);
    setBusy(true);
    try {
      setPw((await revealPassword(id)) ?? '');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    const text = pw ?? (await revealPassword(id)) ?? '';
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-mono">{pw ?? '••••••••'}</span>
      <button type="button" onClick={toggle} disabled={busy} className={eyeClass} aria-label={pw !== null ? 'Hide password' : 'Show password'}>
        {pw !== null ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
      <button type="button" onClick={copy} className={eyeClass} aria-label="Copy password">
        <Copy size={15} />
      </button>
      {copied && <span className="text-xs text-muted">Copied</span>}
    </span>
  );
}

// The password box in the form, with an eye to see what you typed.
export function PasswordInput({ hasSaved }: { hasSaved: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative flex items-center">
      <input
        name="password"
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder={hasSaved ? 'Saved. Type to change it' : ''}
        className="w-full pr-9"
      />
      <button type="button" onClick={() => setShow((v) => !v)} className={`absolute right-1 ${eyeClass}`} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </span>
  );
}
