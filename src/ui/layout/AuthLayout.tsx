import { useEffect, type ReactNode } from 'react';

/** Giriş ekranlarının ortak yerleşimi */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} | Rearline`; }, [title]);
  return (
    <div className="rl">
      <div className="auth">
        <div className="authleft">
          <div className="brand"><div className="row word"><img src="/rearline/brand/rearline.svg" width={82} height={82} alt="" />Rearline</div><p>Kriz Anı Tedarik Karar Destek</p></div>
          <img src="/rearline/illustrations/liman.png" alt="Liman ve yük gemisi çizimi" style={{ width: '100%' }} />
        </div>
        <div className="card authcard">{children}</div>
      </div>
    </div>
  );
}
