import React from 'react';

// Routes
import { Outlet } from 'design/router';

// Components
import { Layout } from 'design/components';

/** The page's frame, standing in for wherever a host places the parts. Pages centre themselves within it. */
const Portfolio: React.FunctionComponent = () => {
  return (
    <Layout justifyItems='stretch'>
      <main>
        <Outlet />
      </main>
    </Layout>
  );
};

export { Portfolio };
