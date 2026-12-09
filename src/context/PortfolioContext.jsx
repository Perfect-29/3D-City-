import { createContext, useContext } from "react";
import { usePortfolioData } from "../hooks/usePortfolioData.js";

export const PortfolioContext = createContext(null);

export function PortfolioProvider({ children }) {
  const data = usePortfolioData();
  return <PortfolioContext.Provider value={data}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const context = useContext(PortfolioContext);
  if (!context) throw new Error("usePortfolio must be used inside PortfolioProvider");
  return context;
}
