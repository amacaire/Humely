"use client";

import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LiveFurtherLinks, LiveNextAction } from '../../../components/learning/LiveExtras';
import { PostPhishingExperience, type ExperienceServices } from '../../../components/learning/PostPhishingExperience';
import { StateScreen } from '../../../components/learning/states';
import { PublicApiError } from '../../../lib/api';
import { learningApi } from '../../../lib/learning-api';
import type { Reward } from '../../../lib/gamification-types';
import { RewardBanner } from '../../../components/gamification/RewardBanner';
import { isLocale, UI } from '../../../lib/learning-i18n';
import type { LearningView, Locale } from '../../../lib/learning-types';

/** /s/:token — the post-phishing learning experience. The secret token is the only identifier in the URL. */
export default function PostPhishingPage() {
  return (
    <Suspense fallback={<StateScreen kind="loading" ui={UI.fr} />}>
      <PostPhishing />
    </Suspense>
  );
}

function PostPhishing() {
  const { campaignToken } = useParams<{ campaignToken: string }>();
  const requested = useSearchParams().get('lang');
  const [lang, setLang] = useState<Locale | undefined>(isLocale(requested) ? requested : undefined);
  const [reward, setReward] = useState<Reward | null>(null);

  const { data, error, isLoading, refetch } = useQuery<LearningView, PublicApiError>({
    queryKey: ['learning', campaignToken, lang],
    queryFn: () => learningApi.get(campaignToken, lang),
    retry: false,
    // Keep the current step and progress while switching language: only the text changes.
    placeholderData: (previous) => previous,
    staleTime: Infinity,
  });

  const services = useMemo<ExperienceServices>(
    () => ({
      // Progress reporting is best-effort: a failed event never blocks the person.
      event: (event) => void learningApi.event(campaignToken, event).catch(() => undefined),
      answer: (questionId, answers) => learningApi.answer(campaignToken, questionId, answers),
      complete: async () => {
        const result = await learningApi.complete(campaignToken);
        if (result.reward) setReward(result.reward);
        return result;
      },
    }),
    [campaignToken],
  );

  const fallbackUi = UI[lang ?? 'fr'];
  if (isLoading && !data) return <StateScreen kind="loading" ui={fallbackUi} />;
  if (error && !data) {
    if (error.status === 410 || error.status === 404) return <StateScreen kind={error.code === 'EXPIRED' ? 'expired' : 'invalid'} ui={fallbackUi} />;
    return <StateScreen kind="error" ui={fallbackUi} onRetry={() => void refetch()} />;
  }
  if (!data) return <StateScreen kind="error" ui={fallbackUi} onRetry={() => void refetch()} />;

  return (
    <PostPhishingExperience
      moment={data.moment}
      progress={data.progress}
      mode="live"
      onLocaleChange={setLang}
      services={services}
      nextAction={reward || data.assignedTrainingTitle ? (
        <>
          {reward && <div className="mb-3"><RewardBanner reward={reward} leagueHref={`/league/${encodeURIComponent(campaignToken)}`} /></div>}
          <LiveNextAction token={campaignToken} ui={UI[data.moment.locale]} assignedTrainingTitle={data.assignedTrainingTitle} />
        </>
      ) : undefined}
      furtherLinks={<LiveFurtherLinks token={campaignToken} ui={UI[data.moment.locale]} />}
    />
  );
}
