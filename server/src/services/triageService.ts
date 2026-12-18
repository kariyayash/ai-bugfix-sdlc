export type PriorityLevel = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export type TargetModule = 'pricing' | 'cart' | 'coupon';

export interface TriageResult {
  priority: PriorityLevel;
  targetModule: TargetModule;
  triageReason: string;
}

const URGENT_KEYWORDS = ['crash', '500', 'checkout', 'payment', 'zero', 'infinity', 'nan', 'security', 'expired'];
const HIGH_KEYWORDS = ['negative', 'wrong', 'broken', 'corrupt', 'discount', 'total', 'fail'];

export function triageTicket(
  title: string,
  description: string,
  requestedModule?: string
): TriageResult {
  const combined = `${title} ${description}`.toLowerCase();

  let targetModule: TargetModule = 'pricing';
  if (requestedModule === 'cart' || requestedModule === 'coupon' || requestedModule === 'pricing') {
    targetModule = requestedModule;
  } else if (combined.includes('coupon') || combined.includes('promo') || combined.includes('expire')) {
    targetModule = 'coupon';
  } else if (combined.includes('cart') || combined.includes('quantity') || combined.includes('item')) {
    targetModule = 'cart';
  }

  const urgentHit = URGENT_KEYWORDS.find((kw) => combined.includes(kw));
  if (urgentHit) {
    return {
      priority: 'URGENT',
      targetModule,
      triageReason: `Matched critical impact keyword "${urgentHit}" in ${targetModule} module.`,
    };
  }

  const highHit = HIGH_KEYWORDS.find((kw) => combined.includes(kw));
  if (highHit) {
    return {
      priority: 'HIGH',
      targetModule,
      triageReason: `Matched high-impact keyword "${highHit}" affecting ${targetModule} calculations.`,
    };
  }

  return {
    priority: 'MEDIUM',
    targetModule,
    triageReason: `Standard functional defect routed to ${targetModule} module.`,
  };
}
