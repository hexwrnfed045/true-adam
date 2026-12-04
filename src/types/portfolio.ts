export type PortfolioFields = {
  displayName: string;
  city: string;
  specialty: string;
  description: string;
};

export type PublicPortfolio = PortfolioFields & {
  id: string;
  photos: string[];
};

export type PortfolioDraft = PublicPortfolio & {
  published: boolean;
  version: number;
};
