import { useState } from 'react';
import { Input, Button, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { COMMON_CURRENCIES } from '../../constants/currencies';
import { APP_NAME } from '../../utils/appBrand';
import type { Region } from '../../types';
import './auth.css';

interface Props {
  userName: string;
  onComplete: (regions: Region[], baseCurrency: string, secondaryCurrency: string, exchangeRate: number) => void;
}

// Map common region names to currency codes
const REGION_CURRENCY_SUGGESTIONS: Record<string, string> = {
  'belgium': 'EUR',
  'india': 'INR',
  'usa': 'USD',
  'united states': 'USD',
  'uk': 'GBP',
  'united kingdom': 'GBP',
  'canada': 'CAD',
  'australia': 'AUD',
  'japan': 'JPY',
  'china': 'CNY',
  'germany': 'EUR',
  'france': 'EUR',
  'spain': 'EUR',
  'italy': 'EUR',
  'netherlands': 'EUR',
  'switzerland': 'CHF',
  'sweden': 'SEK',
  'norway': 'NOK',
  'denmark': 'DKK',
  'singapore': 'SGD',
  'hong kong': 'HKD',
  'new zealand': 'NZD',
  'south korea': 'KRW',
  'mexico': 'MXN',
  'brazil': 'BRL',
  'south africa': 'ZAR',
  'russia': 'RUB',
  'turkey': 'TRY',
  'poland': 'PLN',
  'thailand': 'THB',
  'malaysia': 'MYR',
  'indonesia': 'IDR',
  'philippines': 'PHP',
  'vietnam': 'VND',
  'uae': 'AED',
  'dubai': 'AED',
  'saudi arabia': 'SAR',
  'egypt': 'EGP',
  'israel': 'ILS',
};

export default function RegionSetupScreen({ userName, onComplete }: Props) {
  const { t } = useTranslation();
  const [region1Name, setRegion1Name] = useState('');
  const [region2Name, setRegion2Name] = useState('');
  const [baseCurrency, setBaseCurrency] = useState('EUR');
  const [secondaryCurrency, setSecondaryCurrency] = useState('INR');
  // Fixed exchange rate - removed user input per requirements
  const exchangeRate = 1.0;

  // Auto-suggest currency based on region name
  const handleRegion1Change = (value: string) => {
    setRegion1Name(value);
    const suggestion = REGION_CURRENCY_SUGGESTIONS[value.toLowerCase()];
    if (suggestion) {
      setBaseCurrency(suggestion);
    }
  };

  const handleRegion2Change = (value: string) => {
    setRegion2Name(value);
    const suggestion = REGION_CURRENCY_SUGGESTIONS[value.toLowerCase()];
    if (suggestion) {
      setSecondaryCurrency(suggestion);
    }
  };

  const handleComplete = () => {
    const regions: Region[] = [
      { id: 'region1', name: region1Name.trim() },
      ...(region2Name.trim() ? [{ id: 'region2', name: region2Name.trim() }] : []),
    ];
    onComplete(regions, baseCurrency, region2Name.trim() ? secondaryCurrency : baseCurrency, exchangeRate);
  };

  const isValid = region1Name.trim() && baseCurrency;

  const currencyOptions = COMMON_CURRENCIES.map(c => ({ value: c.code, label: `${c.symbol}  ${c.code} — ${c.name}` }));

  return (
    <div className="pp-auth" data-testid="region-setup-screen">
      <div className="pp-auth__panel pp-auth__panel--wide">
        <div className="pp-auth__logo">
          <img src="/logo.png" alt={APP_NAME} />
        </div>
        <h1 className="pp-auth__title">{t('authUi.regionTitle')}</h1>
        <p className="pp-auth__sub">{t('authUi.regionHi', { name: userName })}</p>

        <div className="pp-region">
          <section className="pp-region__card" aria-labelledby="region-primary">
            <h2 className="pp-region__title" id="region-primary">{t('onboarding.primaryRegion')}</h2>
            <Input
              size="large"
              aria-label={t('onboarding.primaryRegion')}
              placeholder={t('authUi.primaryRegionPlaceholder')}
              value={region1Name}
              onChange={(e) => handleRegion1Change(e.target.value)}
              data-testid="region-primary-name"
            />
            <label className="pp-auth__label" htmlFor="region-base-currency">{t('onboarding.baseCurrency')}</label>
            <Select id="region-base-currency" showSearch size="large" value={baseCurrency} onChange={setBaseCurrency} style={{ width: '100%' }} optionFilterProp="label" options={currencyOptions} />
          </section>

          <section className="pp-region__card" aria-labelledby="region-secondary">
            <h2 className="pp-region__title" id="region-secondary">
              {t('onboarding.secondaryRegion')} <span className="pp-region__optional">({t('authUi.optional')})</span>
            </h2>
            <Input
              size="large"
              aria-label={t('onboarding.secondaryRegion')}
              placeholder={t('authUi.secondaryRegionPlaceholder')}
              value={region2Name}
              onChange={(e) => handleRegion2Change(e.target.value)}
              data-testid="region-secondary-name"
            />
            <label className="pp-auth__label" htmlFor="region-secondary-currency">{t('onboarding.secondaryCurrency')}</label>
            <Select id="region-secondary-currency" showSearch size="large" value={secondaryCurrency} onChange={setSecondaryCurrency} style={{ width: '100%' }} optionFilterProp="label" options={currencyOptions} />
          </section>

          <div className="pp-region__footer">
            <Button type="primary" size="large" block disabled={!isValid} onClick={handleComplete} data-testid="auth-continue">
              {t('authUi.continue')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
