import type { CountryDetail, CountrySummary } from "@sarpbc/types";

export const getCountries = async () => {
  const { countries } = await apiFetch<{ countries: CountrySummary[] }>("/countries");

  return countries;
};

export const getCountry = async (code: string, query: { limit: number; offset: number }) => {
  const res = await nullOnNotFound(
    apiFetch<{ country: CountryDetail }>(`/countries/${encodeURIComponent(code)}`, { query }),
  );

  return res?.country ?? null;
};

export const useCountryName = () => {
  const { locale } = useI18n();

  const names = computed(
    () => new Intl.DisplayNames([locale.value], { fallback: "code", type: "region" }),
  );

  return (code: string) => names.value.of(code.toUpperCase()) ?? code;
};
