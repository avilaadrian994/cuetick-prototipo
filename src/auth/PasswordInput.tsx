import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordInput({ value, onChange, error, autoFocus, placeholder, disabled }: { value: string; onChange: (v: string) => void; error?: boolean; autoFocus?: boolean; placeholder?: string; disabled?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input className={`input${error ? ' error' : ''}`} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} placeholder={placeholder} disabled={disabled} style={{ paddingRight: 40 }} />
      <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <Eye size={16} strokeWidth={1} /> : <EyeOff size={16} strokeWidth={1} />}
      </button>
    </div>
  );
}

export function pwRules(pw: string, email: string, name: string) {
  return [
    { t: 'At least 12 characters', ok: pw.length >= 12 },
    { t: 'Letters and numbers', ok: /[a-z]/i.test(pw) && /\d/.test(pw) },
    { t: 'Not your email or name', ok: !!pw && !pw.toLowerCase().includes(email.split('@')[0].toLowerCase()) && !name.toLowerCase().split(' ').some((n) => n && pw.toLowerCase().includes(n)) },
  ];
}
