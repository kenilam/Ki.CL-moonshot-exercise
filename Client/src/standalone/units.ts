const UNITS = {
  design: {
    address: '/design',
    env: 'KICL_DESIGN_URL',
    url: 'https://dev.ki-cl.com/design',
  },
  moonshot: {
    address: '/moonshot',
    env: 'KICL_MOONSHOT_URL',
    url: 'http://localhost:3301',
  },
} as const;

const DEV = { assets: 'https://dev.ki-cl.com' } as const;

export { DEV, UNITS };
