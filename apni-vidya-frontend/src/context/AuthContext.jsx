import React, { createContext, useContext, useState, useEffect } from 'react';
import { GET, onAuthExpired, sessionToken, storeToken } from '../utils/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(sessionToken);
  const [loading, setLoading] = useState(true);
  const [institute, setInstitute] = useState(null);

  const [failure, setFailure] = useState(false);
  useEffect(() => {
    let current=true
    if(!token){setLoading(false);return}
    async function restore(){
      try{
        const u=await GET('/auth/me')
        let inst=null
        if(u.role!=='super_admin'){
          try{inst=await GET('/institutes/mine')}catch(e){if(e.status!==404)throw e}
        }
        if(current){setUser(u);setInstitute(inst);setLoading(false)}
      }catch(e){if(current && e.status!==401)setFailure(true)}
    }
    restore()
    return ()=>{current=false}
  },[token]);

  useEffect(() => {
    const unsub = onAuthExpired(() => logout());
    return unsub;
  }, []);

  useEffect(() => {
    function syncSession(event) {
      if (event.storageArea !== localStorage || (event.key && event.key !== 'av2_token')) return;
      const stored = sessionToken();
      if (stored !== token) {
        setLoading(Boolean(stored));
        setFailure(false);
        setUser(null);
        setInstitute(null);
        setToken(stored);
      }
    }
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, [token]);

  const login = (newUser, newToken, remember = false) => {
    storeToken(newToken, remember);
    if (newToken !== token) setInstitute(null);
    setLoading(newToken!==token);setFailure(false);setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    storeToken(null);
    setFailure(false);setToken(null);
    setUser(null);
    setInstitute(null);
  };

  const updateUser = (updates) => {
    setUser(prev => prev ? { ...prev, ...updates } : null);
  };

  const updateInstitute = (inst) => {
    setInstitute(inst);
  };

  if(failure)return <div className="card">Unable to restore this session. <button onClick={()=>location.reload()}>Retry</button> <button onClick={logout}>Sign out</button></div>
  return (
    <AuthContext.Provider value={{
      user, token, loading, institute,
      login, logout, updateUser, updateInstitute, setInstitute
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
