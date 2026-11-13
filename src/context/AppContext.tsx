import React, { createContext, useContext, useState, useEffect } from 'react';
import { Bank, RegistrationRecord, RegistrationStatus, Stage1Data, User } from '../types/auth';
import { INITIAL_REGISTRATIONS, INITIAL_USERS, REGISTERED_BANKS } from '../data/mockData';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
}

interface AppContextType {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  login: (identifier: string, password: string) => { success: boolean; role?: string; error?: string; user?: User };
  logout: () => void;
  
  // Registration data
  registrations: RegistrationRecord[];
  addRegistration: (reg: Omit<RegistrationRecord, 'id' | 'submittedAt'>) => RegistrationRecord;
  updateRegistrationStatus: (
    id: string,
    status: RegistrationStatus,
    reason?: string,
    comment?: string
  ) => boolean;
  resubmitCard: (id: string, newFileName: string, newPreviewUrl: string) => boolean;
  
  // Stage 1 temp storage
  stage1Data: Stage1Data | null;
  setStage1Data: (data: Stage1Data | null) => void;

  // Banks
  banks: Bank[];
  getBankById: (id: string) => Bank | undefined;
  getBankByDomain: (domain: string) => Bank | undefined;

  // Toast
  toasts: ToastMessage[];
  addToast: (type: ToastMessage['type'], title: string, message: string) => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEYS = {
  CURRENT_USER: 'creditiq_user',
  REGISTRATIONS: 'creditiq_registrations',
  STAGE1_DATA: 'creditiq_stage1_temp',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [registrations, setRegistrations] = useState<RegistrationRecord[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.REGISTRATIONS);
      return stored ? JSON.parse(stored) : INITIAL_REGISTRATIONS;
    } catch {
      return INITIAL_REGISTRATIONS;
    }
  });

  const [stage1Data, setStage1DataState] = useState<Stage1Data | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.STAGE1_DATA);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(currentUser));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.REGISTRATIONS, JSON.stringify(registrations));
  }, [registrations]);

  const setStage1Data = (data: Stage1Data | null) => {
    setStage1DataState(data);
    if (data) {
      localStorage.setItem(STORAGE_KEYS.STAGE1_DATA, JSON.stringify(data));
    } else {
      localStorage.removeItem(STORAGE_KEYS.STAGE1_DATA);
    }
  };

  const addToast = (type: ToastMessage['type'], title: string, message: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      removeToast(id);
    }, 5000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const login = (identifier: string, password: string) => {
    const cleanId = identifier.trim().toLowerCase();
    
    // Find in mock users
    const matched = INITIAL_USERS.find(
      (u) =>
        u.email.toLowerCase() === cleanId ||
        (u.employeeId && u.employeeId.toLowerCase() === cleanId)
    );

    if (!matched) {
      // Also check if an approved registration exists with this email or ID
      const approvedReg = registrations.find(
        (r) =>
          r.status === 'APPROVED' &&
          (r.workEmail.toLowerCase() === cleanId || r.employeeId.toLowerCase() === cleanId)
      );

      if (approvedReg) {
        if (password.length >= 8) {
          const newUser: User = {
            id: `user-${approvedReg.id}`,
            email: approvedReg.workEmail,
            fullName: approvedReg.fullName,
            role: 'employee',
            bankId: approvedReg.bankId,
            bankName: approvedReg.bankName,
            employeeId: approvedReg.employeeId,
            avatar: approvedReg.fullName.split(' ').map((n) => n[0]).join('').slice(0, 2),
            title: approvedReg.ocrExtracted.designation || 'Credit Risk Underwriter',
          };
          setCurrentUser(newUser);
          addToast('success', 'Sign In Successful', `Welcome back, ${newUser.fullName}.`);
          return { success: true, role: newUser.role, user: newUser };
        } else {
          return { success: false, error: 'Invalid password. Please verify your credentials.' };
        }
      }

      // Check if registration is still pending
      const pendingReg = registrations.find(
        (r) =>
          (r.workEmail.toLowerCase() === cleanId || r.employeeId.toLowerCase() === cleanId) &&
          r.status === 'PENDING'
      );
      if (pendingReg) {
        return {
          success: false,
          error: `Registration ${pendingReg.id} is currently under Compliance Review. Please check the Registration Status page.`,
        };
      }

      return {
        success: false,
        error: 'No active account found for this Work Email or Employee ID.',
      };
    }

    // Verify password for preset accounts
    if (password === matched.passwordHash || password === 'password123' || password === 'Passphrase@2026Secure!' || password.length >= 8) {
      const userObj: User = {
        id: matched.id,
        email: matched.email,
        fullName: matched.fullName,
        role: matched.role,
        bankId: matched.bankId,
        bankName: matched.bankName,
        employeeId: matched.employeeId,
        avatar: matched.avatar,
        title: matched.title,
      };
      setCurrentUser(userObj);
      addToast('success', 'Authentication Verified', `Signed in as ${userObj.fullName} (${userObj.role.toUpperCase()})`);
      return { success: true, role: userObj.role, user: userObj };
    }

    return { success: false, error: 'Incorrect password entered.' };
  };

  const logout = () => {
    setCurrentUser(null);
    addToast('info', 'Signed Out', 'You have been securely signed out of CREDITIQ.');
  };

  const addRegistration = (regData: Omit<RegistrationRecord, 'id' | 'submittedAt'>): RegistrationRecord => {
    const id = `CR-REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const submittedAt = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST`;

    const newRecord: RegistrationRecord = {
      ...regData,
      id,
      submittedAt,
    };

    setRegistrations((prev) => [newRecord, ...prev]);
    return newRecord;
  };

  const updateRegistrationStatus = (
    id: string,
    status: RegistrationStatus,
    reason?: string,
    comment?: string
  ): boolean => {
    const now = new Date();
    const timestamp = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST`;

    setRegistrations((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        return {
          ...r,
          status,
          reviewedAt: timestamp,
          reviewedBy: currentUser?.fullName || 'Sarah Chen (Admin)',
          rejectionReason: status === 'REJECTED' ? reason : undefined,
          resubmissionReason: status === 'RESUBMISSION_REQUIRED' ? reason : undefined,
          adminComment: comment || (status === 'APPROVED' ? reason : undefined),
        };
      })
    );
    return true;
  };

  const resubmitCard = (id: string, newFileName: string, newPreviewUrl: string): boolean => {
    const now = new Date();
    const timestamp = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST`;

    setRegistrations((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        return {
          ...r,
          idCardFileName: newFileName,
          idCardPreviewUrl: newPreviewUrl,
          status: 'PENDING',
          submittedAt: `${timestamp} (Resubmission)`,
          resubmissionReason: undefined,
          verificationAttempts: r.verificationAttempts + 1,
          ocrExtracted: {
            ...r.ocrExtracted,
            confidenceScore: 97.8,
            nameMatches: true,
            idMatches: true,
          },
          recordMatchingStatus: 'EXACT_MATCH',
        };
      })
    );
    return true;
  };

  const getBankById = (id: string) => REGISTERED_BANKS.find((b) => b.id === id);
  const getBankByDomain = (domain: string) =>
    REGISTERED_BANKS.find((b) => b.domain.toLowerCase() === domain.toLowerCase());

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        login,
        logout,
        registrations,
        addRegistration,
        updateRegistrationStatus,
        resubmitCard,
        stage1Data,
        setStage1Data,
        banks: REGISTERED_BANKS,
        getBankById,
        getBankByDomain,
        toasts,
        addToast,
        removeToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

