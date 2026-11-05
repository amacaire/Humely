'use client';

import { useEffect, useRef, useState } from 'react';
import { PricingCalculator } from './PricingCalculator';
import { PricingAdvisor } from './PricingAdvisor';

/**
 * Wires the calculator's discreet "besoin d'aide ?" button to the advisor questionnaire: the advisor
 * stays unmounted (not just visually hidden) until asked for, then scrolls into view once it has
 * actually rendered — a plain anchor link can't do this since there's nothing to jump to until the
 * questionnaire exists in the DOM.
 */
export function PricingTools() {
  const [showAdvisor, setShowAdvisor] = useState(false);
  const advisorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showAdvisor) advisorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showAdvisor]);

  return (
    <>
      <PricingCalculator onAskAdvisor={() => setShowAdvisor(true)} />
      {showAdvisor && (
        <div ref={advisorRef}>
          <PricingAdvisor />
        </div>
      )}
    </>
  );
}
