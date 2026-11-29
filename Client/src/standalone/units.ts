const UNITS = {
  design: {
    address: '/design',
    env: 'KICL_DESIGN_URL',
  },
  moonshot: {
    address: '/moonshot',
    env: 'KICL_MOONSHOT_URL',
  },
} as const;

export { UNITS };
