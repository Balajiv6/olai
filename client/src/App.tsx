import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { App as AntApp, Spin, Input, Button, Typography, Modal } from 'antd';
import { SafetyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useAppData } from './context/AppContext';
import { PrivacyProvider } from './context/PrivacyContext';
import PinInput from './components/Auth/PinInput';
import AppLockGuard from './components/Auth/AppLockGuard';
import ForgotPinScreen from './components/Auth/ForgotPinScreen';
import RegionSetupScreen from './components/Auth/RegionSetupScreen';
import AppLayout from './components/Layout/AppLayout';
import DashboardPage from './components/Dashboard/DashboardPage';
import SavingsGoalsPage from './components/SavingsGoals/SavingsGoalsPage';
import ExpensesPage from './components/Expenses/ExpensesPage';
import LoansPage from './components/Loans/LoansPage';
import PlannerPage from './components/Planner/PlannerPage';
import LegacyPlannerRedirect from './components/Layout/LegacyPlannerRedirect';
import ProfilePage from './components/Profile/profile';
import FitnessPage from './components/Fitness/FitnessPage';
import PrivacyPolicyPage from './components/Legal/PrivacyPolicyPage';
import { validateName } from './utils/validation';
import { APP_NAME } from './utils/appBrand';
import type { Region } from './types';
import { ThemeProvider, ThemedConfigProvider } from './context/ThemeContext';

const { Text } = Typography;

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: 'red', fontFamily: 'monospace' }}>
          <h2>Something went wrong</h2>
          <pre>{this.state.error?.message}</pre>
          <pre>{this.state.error?.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function NameInputScreen({ onConfirm }: { onConfirm: (name: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const { isMobile } = { isMobile: window.innerWidth < 768 };
  const { t } = useTranslation();

  const handleSubmit = () => {
    const trimmed = name.trim();
    const validation = validateName(trimmed);
    if (!validation.isValid) {
      setError(validation.error || '');
      return;
    }
    setError('');
    onConfirm(trimmed);
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'linear-gradient(160deg, #071a0f 0%, #0e2d1c 40%, #163d28 70%, #1d5235 100%)',
      padding: '20px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Decorative orbs */}
      <div style={{ position: 'absolute', top: '15%', left: '10%', width: 240, height: 240, borderRadius: '50%', background: 'radial-gradient(circle, rgba(82,168,122,0.3) 0%, transparent 70%)', filter: 'blur(50px)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '10%', right: '8%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(45,122,82,0.4) 0%, transparent 70%)', filter: 'blur(60px)', pointerEvents: 'none' }} />

      <div style={{
        background: 'rgba(255,255,255,0.07)',
        backdropFilter: 'blur(32px)',
        WebkitBackdropFilter: 'blur(32px)',
        borderRadius: 28,
        border: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '0 32px 80px rgba(0,0,0,0.4)',
        padding: isMobile ? '32px 24px 36px' : '44px 40px 48px',
        width: isMobile ? '92%' : 380,
        maxWidth: 380,
        textAlign: 'center',
        animation: 'scaleIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both',
      }}>
        <div style={{
          width: isMobile ? 72 : 84, height: isMobile ? 72 : 84,
          borderRadius: 20, margin: '0 auto 20px',
          background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        }}>
          <img src="/logo.png" alt={APP_NAME} style={{ width: '72%', height: '72%', borderRadius: 10, objectFit: 'cover' }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        </div>
        <h2 style={{ margin: '0 0 8px 0', color: 'white', fontWeight: 800, fontSize: isMobile ? 22 : 26, letterSpacing: '-0.03em' }}>
          {t('auth.welcomeTo', { appName: APP_NAME })}
        </h2>
        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, margin: '0 0 24px 0', fontWeight: 500 }}>
          {t('auth.whatsYourName')}
        </p>
        <Input
          size="large"
          placeholder={t('auth.namePlaceholder')}
          value={name}
          onChange={e => { setName(e.target.value); setError(''); }}
          onPressEnter={handleSubmit}
          autoFocus
          status={error ? 'error' : undefined}
          style={{
            marginBottom: 4,
            background: 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.18)',
            color: 'white',
            borderRadius: 12,
          }}
        />
        {error && (
          <Text type="danger" style={{ display: 'block', fontSize: 12, marginBottom: 8, textAlign: 'left' }}>
            {error}
          </Text>
        )}
        <Button
          type="primary"
          size="large"
          block
          disabled={!name.trim()}
          onClick={handleSubmit}
          style={{ marginTop: 12, height: 46, borderRadius: 12, fontWeight: 700, fontSize: 15 }}
        >
          {t('common.next')}
        </Button>
      </div>
    </div>
  );
}

// Component to check if region setup is needed after authentication
function AppWithRegionSetup() {
  const { data, loading, updateData } = useAppData();
  const { storedUserName, biometricAvailable, biometricEnabled, toggleBiometric, getBiometricType } = useAuth();
  const { message } = AntApp.useApp();
  const { t } = useTranslation();
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometric');
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    const checkBiometricPrompt = async () => {
      // Don't show if already dismissed
      const dismissed = localStorage.getItem('biometric_prompt_dismissed');
      if (dismissed === 'true') return;

      // Only show if biometric is available but not enabled
      if (biometricAvailable && !biometricEnabled) {
        const type = await getBiometricType();
        setBiometricType(type);
        // Small delay to let the app settle after login
        setTimeout(() => setShowBiometricPrompt(true), 500);
      }
    };

    checkBiometricPrompt();
  }, [biometricAvailable, biometricEnabled, getBiometricType]);

  const handleEnableBiometric = async () => {
    setEnrolling(true);
    try {
      await toggleBiometric(true);
      message.success(`${biometricType} authentication enabled successfully!`);
      setShowBiometricPrompt(false);
      localStorage.setItem('biometric_prompt_dismissed', 'true');
    } catch (error: any) {
      message.error(error?.message || 'Failed to enable biometric authentication');
    } finally {
      setEnrolling(false);
    }
  };

  const handleSkipBiometric = () => {
    setShowBiometricPrompt(false);
    localStorage.setItem('biometric_prompt_dismissed', 'true');
  };

  const handleRemindLater = () => {
    setShowBiometricPrompt(false);
    // Don't set dismissed flag, so it shows again on next login
  };

  if (loading || !data) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  const settings = data.settings;
  
  // Show region setup only if the one-time onboarding has never been completed.
  // setupCompleted is set to true after the first RegionSetupScreen.onComplete fires.
  // hasRegionsConfigured is a backward-compatibility fallback for users who set up
  // before the setupCompleted flag existed.
  const hasRegionsConfigured = settings?.regions && settings.regions.length >= 1;

  if (settings?.setupCompleted === false && !hasRegionsConfigured) {
    return (
      <>
        <RegionSetupScreen
          userName={storedUserName || 'User'}
          onComplete={async (regions: Region[], baseCurrency: string, secondaryCurrency: string, exchangeRate: number) => {
            // Save regions, currency settings, and mark onboarding as complete
            await updateData({
              settings: {
                ...settings,
                regions,
                baseCurrencyCode: baseCurrency,
                secondaryCurrencyCode: secondaryCurrency,
                displayCurrency: baseCurrency,
                eurToInrRate: exchangeRate,
                userName: storedUserName || undefined,
                setupCompleted: true,
              },
            });
          }}
        />
        
        {/* Biometric Enrollment Modal */}
        <Modal
          open={showBiometricPrompt}
          onCancel={handleRemindLater}
          footer={[
            <Button key="skip" onClick={handleSkipBiometric}>
              {t('biometricEnroll.dontAskAgain')}
            </Button>,
            <Button key="later" onClick={handleRemindLater}>
              {t('biometricEnroll.remindLater')}
            </Button>,
            <Button key="enable" type="primary" loading={enrolling} onClick={handleEnableBiometric}>
              {t('biometricEnroll.enable', { biometricType })}
            </Button>,
          ]}
          closable={false}
          centered
        >
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <SafetyOutlined style={{ fontSize: 56, color: '#52a87a', marginBottom: 16 }} />
            <h2 style={{ marginBottom: 8 }}>{t('biometricEnroll.title', { biometricType })}</h2>
            <Text type="secondary">
              {t('biometricEnroll.body', { biometricType })}
            </Text>
          </div>
        </Modal>
      </>
    );
  }

  // Regions are configured (or user has existing data), show main app
  return (
    <>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/savings" element={<SavingsGoalsPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/loans" element={<LoansPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/todos" element={<LegacyPlannerRedirect tab="tasks" />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/personal-info" element={<Navigate to="/profile" replace />} />
          <Route path="/fitness" element={<FitnessPage />} />
          <Route path="/fitness/workout-plans" element={<Navigate to="/fitness?sheet=workout" replace />} />
          <Route path="/fitness/measurements" element={<Navigate to="/fitness?sheet=weight" replace />} />
          <Route path="/fitness/steps" element={<Navigate to="/fitness?sheet=steps" replace />} />
          <Route path="/notes" element={<LegacyPlannerRedirect tab="notes" />} />
          <Route path="/settings" element={<Navigate to="/profile" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
      
      {/* Biometric Enrollment Modal */}
      <Modal
        open={showBiometricPrompt}
        onCancel={handleRemindLater}
        footer={[
          <Button key="skip" onClick={handleSkipBiometric}>
            {t('biometricEnroll.dontAskAgain')}
          </Button>,
          <Button key="later" onClick={handleRemindLater}>
            {t('biometricEnroll.remindLater')}
          </Button>,
          <Button key="enable" type="primary" loading={enrolling} onClick={handleEnableBiometric}>
            {t('biometricEnroll.enable', { biometricType })}
          </Button>,
        ]}
        closable={false}
        centered
      >
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <SafetyOutlined style={{ fontSize: 56, color: '#52a87a', marginBottom: 16 }} />
          <h2 style={{ marginBottom: 8 }}>{t('biometricEnroll.title', { biometricType })}</h2>
          <Text type="secondary">
            {t('biometricEnroll.body', { biometricType })}
          </Text>
        </div>
      </Modal>
    </>
  );
}

function AuthGate() {
  const { isAuthenticated, isSetup, loading, login, setup, checkAuth, storedUserName } = useAuth();
  const { t } = useTranslation();
  const [setupName, setSetupName] = useState('');
  const [showForgotPin, setShowForgotPin] = useState(false);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  // Step 1: ask for name
  if (!isSetup && !setupName) {
    return <NameInputScreen onConfirm={setSetupName} />;
  }

  // Step 2: set PIN
  if (!isSetup && setupName) {
    return (
      <PinInput
        onSubmit={(pin) => setup(pin, setupName)}
        title={t('auth.welcome', { name: setupName })}
        subtitle={t('auth.setPIN')}
        confirmMode
      />
    );
  }

  if (!isAuthenticated) {
    if (showForgotPin) {
      return (
        <ForgotPinScreen
          onSuccess={() => { setShowForgotPin(false); checkAuth(); }}
          onCancel={() => setShowForgotPin(false)}
        />
      );
    }

    const loginTitle = storedUserName ? t('auth.welcome', { name: storedUserName }) : t('auth.welcomeBack');
    return (
      <PinInput
        onSubmit={login}
        title={loginTitle}
        subtitle={t('auth.enterPIN')}
        onForgotPin={() => setShowForgotPin(true)}
      />
    );
  }

  // Step 3: After authentication, check if regions are set up
  return (
    <AppProvider>
      <AppWithRegionSetup />
    </AppProvider>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
      <ThemedConfigProvider>
        <AntApp>
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <AuthProvider>
              <PrivacyProvider>
                <AppLockGuard />
                <Routes>
                  <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                  <Route path="*" element={<AuthGate />} />
                </Routes>
              </PrivacyProvider>
            </AuthProvider>
          </BrowserRouter>
        </AntApp>
      </ThemedConfigProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
