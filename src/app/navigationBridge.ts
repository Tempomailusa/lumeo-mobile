type ProviderRouteHandler = () => void;

let providerHandler: ProviderRouteHandler | null = null;

export const registerProviderNavigator = (handler: ProviderRouteHandler | null) => {
  providerHandler = handler;
};

export const navigateToProviders = () => {
  providerHandler?.();
};
