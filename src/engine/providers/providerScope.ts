export const DEFAULT_PROVIDER_AUTHOR = 'default';

export const providerAuthor = (author?: string): string => {
  const trimmed = author?.trim();
  return trimmed || DEFAULT_PROVIDER_AUTHOR;
};

export const providerScopeId = (
  author: string | undefined,
  providerValue: string,
): string => `${encodeURIComponent(providerAuthor(author))}/${encodeURIComponent(providerValue)}`;
