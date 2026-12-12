import { Fragment } from 'react';
import type { CandidatePlan } from '../../types/contract';
import { usd } from '../format';

/** "SUP-02 x40 + SUP-04 x25": her sipariş satırı bölünmez (tire dahil); satır sonu yalnızca " + " arasında */
export function PlanLines({ plan, empty = 'Sipariş yok', withCost = false }: { plan: CandidatePlan; empty?: string; withCost?: boolean }) {
  if (plan.lines.length === 0) return <>{empty}</>;
  return (
    <>
      {plan.lines.map((l, i) => (
        <Fragment key={l.supplier_id}>
          {i > 0 && ' + '}
          <span className="whitespace-nowrap">{`${l.supplier_id} x${l.qty}`}</span>
        </Fragment>
      ))}
      {withCost && <span className="whitespace-nowrap">{` · ${usd(plan.cost_usd)}`}</span>}
    </>
  );
}
