import React, { Fragment, useEffect, useRef, useState } from 'react';

// Constants
import { SESSION_ENDED } from 'moonshot/constants';

import { Words } from './words';

/** The API sets `aud` (anon or user) beside the httpOnly session cookies. */
const hasSession = () => {
  return /(?:^|;\s*)aud=(anon|user)(?:;|$)/.test(document.cookie);
};

/** Resolves once the browser holds a session, or with the words for a 401 over the page. */
const checkSession = async () => {
  const refusal = {
    title: <Words context='failed' />,
    message: <Words context='cookies' />,
  };

  try {
    const response = await fetch('/api/session', {
      credentials: 'include',
      method: 'POST',
    });

    return response.ok && hasSession() ? undefined : refusal;
  } catch (error) {
    console.error('Session: check failed', error);
    return refusal;
  }
};

/**
 * When the module's API refuses the session, the page remounts, so the route
 * checks the session again and the module asks again under it. Once only: a
 * session the API still refuses straight after (a revoked sign-in whose token
 * hasn't expired) would loop, so the module's own message stays.
 */
const Session: React.FunctionComponent<React.PropsWithChildren> = ({
  children,
}) => {
  const [mount, setMount] = useState(0);
  const renewed = useRef(false);

  useEffect(() => {
    const ended = () => {
      if (renewed.current) {
        return;
      }

      renewed.current = true;
      setMount((count) => {
        return count + 1;
      });
    };

    addEventListener(SESSION_ENDED, ended);

    return () => {
      removeEventListener(SESSION_ENDED, ended);
    };
  }, []);

  return <Fragment key={mount}>{children}</Fragment>;
};

export { Session, checkSession };
