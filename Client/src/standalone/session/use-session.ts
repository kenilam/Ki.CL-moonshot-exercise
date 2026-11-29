import { useEffect, useRef, useState } from 'react';

// Constants
import { SESSION_ENDED } from 'moonshot/constants';

// Session
import { exchange, hasSession, type Outcome } from './exchange';

type Stage = 'probe' | Outcome;

function useSession() {
  const [stage, setStage] = useState<Stage>(() => {
    return hasSession() ? 'ready' : 'probe';
  });

  /*
   * When the module's API refuses the session, start a new one; the module
   * remounts under it. Once only: a session the API still refuses straight
   * after (a revoked sign-in whose token hasn't expired) would loop.
   */
  const renewed = useRef(false);

  useEffect(() => {
    const ended = () => {
      setStage(renewed.current ? 'failed' : 'probe');
      renewed.current = true;
    };

    addEventListener(SESSION_ENDED, ended);

    return () => {
      return removeEventListener(SESSION_ENDED, ended);
    };
  }, []);

  useEffect(() => {
    if (stage !== 'probe') {
      return;
    }

    let cancelled = false;

    void exchange().then((outcome) => {
      if (!cancelled) {
        setStage(outcome);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [stage]);

  return stage;
}

export { useSession };
