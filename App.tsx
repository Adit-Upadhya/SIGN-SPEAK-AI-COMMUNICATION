
import React, { useState, useEffect, useRef } from 'react';
import { AppView, HistoryItem, GestureResult, Language, SUPPORTED_LANGUAGES } from './types';
import CameraView, { CameraHandle } from './components/CameraView';
import { recognizeGesture, generateSpeech } from './services/geminiService';

// Audio Utility Functions
function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.HOME);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [lastResult, setLastResult] = useState<GestureResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>('Japanese');
  const [isSpeaking, setIsSpeaking] = useState<string | null>(null);
  const [isRealtime, setIsRealtime] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const cameraRef = useRef<CameraHandle>(null);
  const realtimeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('sign_speak_history_v4');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (realtimeTimerRef.current) {
        window.clearInterval(realtimeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('sign_speak_history_v4', JSON.stringify(history));
  }, [history]);

  // Real-time loop control
  useEffect(() => {
    if (isRealtime && currentView === AppView.HOME) {
      realtimeTimerRef.current = window.setInterval(() => {
        if (!isProcessing) {
          cameraRef.current?.captureFrame();
        }
      }, 4000); // 4 seconds interval to be polite to the API but feel live
    } else {
      if (realtimeTimerRef.current) {
        window.clearInterval(realtimeTimerRef.current);
      }
    }
    return () => {
      if (realtimeTimerRef.current) window.clearInterval(realtimeTimerRef.current);
    };
  }, [isRealtime, isProcessing, currentView]);

  const speakText = async (text: string, langName: string) => {
    try {
      setIsSpeaking(text);
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      const ctx = audioContextRef.current;
      const base64Audio = await generateSpeech(text, langName);
      const audioBuffer = await decodeAudioData(decodeBase64(base64Audio), ctx);
      
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.onended = () => setIsSpeaking(null);
      source.start();
    } catch (error) {
      console.error("Speech error:", error);
      setIsSpeaking(null);
    }
  };

  const handleCapture = async (base64Image: string) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const result = await recognizeGesture(base64Image, selectedLanguage);
      
      // Avoid duplicate alerts for the same word in real-time mode
      if (lastResult?.english !== result.english) {
        setLastResult(result);
        
        const newItem: HistoryItem = {
          id: crypto.randomUUID(),
          imageData: `data:image/jpeg;base64,${base64Image}`,
          english: result.english,
          translation: result.translation,
          targetLanguage: result.targetLanguage,
          timestamp: Date.now(),
        };
        setHistory(prev => [newItem, ...prev].slice(0, 50));

        // Automatically speak the English word
        await speakText(result.english, 'English');
      }
    } catch (error) {
      console.error("Recognition failed:", error);
      // In real-time mode, we don't want to spam alerts
      if (!isRealtime) alert("Recognition failed. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const clearHistory = () => {
    if (window.confirm("Are you sure you want to clear your history?")) {
      setHistory([]);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa]">
      {/* Sleek Navigation Bar */}
      <header className="bg-white/90 backdrop-blur-xl border-b sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-6 h-18 flex items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => {setCurrentView(AppView.HOME); setIsRealtime(false);}}>
            <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg group-hover:rotate-12 transition-transform">
              <span className="text-white font-black text-xl">S</span>
            </div>
            <div className="flex flex-col">
              <h1 className="text-lg font-black text-gray-900 tracking-tight leading-none">Sign Speak</h1>
              <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest mt-1">AI Hub</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-1 bg-gray-100 p-1 rounded-2xl">
              <button
                onClick={() => setCurrentView(AppView.HOME)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                  currentView === AppView.HOME ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Camera
              </button>
              <button
                onClick={() => setCurrentView(AppView.HISTORY)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                  currentView === AppView.HISTORY ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                History
              </button>
            </nav>

            <div className="relative group pl-2 border-l border-gray-200">
               <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value as Language)}
                className="appearance-none bg-gray-100 border-none text-gray-900 text-[11px] font-black uppercase tracking-widest rounded-xl px-4 py-2 pr-8 focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer transition-all hover:bg-gray-200"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>{lang}</option>
                ))}
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-6 pb-24">
        {currentView === AppView.HOME ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-700">
            
            {/* 1. Camera Section (Primary Focus) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <h2 className="text-sm font-black text-gray-400 uppercase tracking-[0.3em]">Live Feed</h2>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <span className="text-[11px] font-black text-gray-500 uppercase tracking-widest">Real-time Recognition</span>
                    <div 
                      onClick={() => setIsRealtime(!isRealtime)}
                      className={`relative w-12 h-6 rounded-full transition-colors duration-300 ${isRealtime ? 'bg-blue-600' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform duration-300 ${isRealtime ? 'translate-x-6' : 'translate-x-0 shadow-sm'}`}></div>
                    </div>
                  </label>
                </div>
              </div>
              
              <CameraView ref={cameraRef} onCapture={handleCapture} isProcessing={isProcessing} />
              
              {!isRealtime && (
                <div className="flex justify-center pt-2">
                  <button
                    onClick={() => cameraRef.current?.captureFrame()}
                    disabled={isProcessing}
                    className={`group relative overflow-hidden px-12 py-5 rounded-[2rem] font-black text-lg uppercase tracking-widest transition-all transform active:scale-95 shadow-xl ${
                      isProcessing ? 'bg-gray-200 text-gray-400 scale-95' : 'bg-blue-600 text-white hover:bg-blue-700 hover:-translate-y-1 shadow-blue-500/20'
                    }`}
                  >
                    <span className="relative z-10 flex items-center gap-3">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      {isProcessing ? 'Thinking...' : 'Analyze Gesture'}
                    </span>
                    <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  </button>
                </div>
              )}
            </div>

            {/* 2. Dashboard / Result Section */}
            <div className="bg-white rounded-[2.5rem] p-12 shadow-sm border border-gray-100 text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"></div>
              {lastResult ? (
                <div className="space-y-8 animate-in zoom-in-95 duration-500">
                  <div className="space-y-4">
                    <span className="inline-block px-4 py-1.5 bg-blue-50 text-blue-600 text-[11px] font-black uppercase tracking-[0.3em] rounded-full">Interpretation Result</span>
                    <div className="flex flex-col items-center">
                      <h2 className="text-8xl font-black text-gray-900 tracking-tighter leading-tight drop-shadow-sm">{lastResult.english}</h2>
                      <div className="mt-8 pt-8 border-t border-gray-50 w-full max-w-sm mx-auto">
                        <p className="text-5xl text-indigo-600 font-bold tracking-tight">{lastResult.translation}</p>
                        <p className="text-xs text-gray-400 font-black uppercase tracking-[0.4em] mt-3">{lastResult.targetLanguage}</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row justify-center gap-4 pt-6">
                    <ActionButton 
                      label="English Voice" 
                      onClick={() => speakText(lastResult.english, 'English')}
                      isActive={isSpeaking === lastResult.english}
                      variant="light"
                    />
                    <ActionButton 
                      label={`${lastResult.targetLanguage} Voice`} 
                      onClick={() => speakText(lastResult.translation, lastResult.targetLanguage)}
                      isActive={isSpeaking === lastResult.translation}
                      variant="dark"
                    />
                  </div>
                </div>
              ) : (
                <div className="py-20 flex flex-col items-center space-y-6">
                  <div className="w-20 h-20 bg-gray-50 rounded-[2rem] flex items-center justify-center animate-pulse border-2 border-dashed border-gray-200">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-gray-300 tracking-tight">System Idle</h3>
                    <p className="text-sm text-gray-400 mt-2 font-medium">Results will appear here when a gesture is identified</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-8 animate-in slide-in-from-bottom-8 duration-700">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <h2 className="text-3xl font-black text-gray-900 tracking-tighter">History</h2>
                <span className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Review past identifications</span>
              </div>
              {history.length > 0 && (
                <button
                  onClick={clearHistory}
                  className="text-[10px] text-red-400 hover:text-red-600 font-black uppercase tracking-[0.2em] px-6 py-3 border-2 border-red-50 hover:border-red-100 rounded-2xl transition-all"
                >
                  Flush Log
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="bg-white rounded-[3rem] p-32 text-center border border-gray-100 flex flex-col items-center shadow-sm">
                <div className="w-20 h-20 bg-gray-50 rounded-[2.5rem] flex items-center justify-center mb-6">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9l-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </div>
                <p className="text-gray-400 font-bold text-lg">No session data found.</p>
                <button onClick={() => setCurrentView(AppView.HOME)} className="mt-6 text-blue-600 font-black uppercase tracking-widest text-xs hover:text-blue-700 underline underline-offset-8 decoration-2">Back to Camera</button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {history.map((item) => (
                  <div key={item.id} className="bg-white rounded-[2rem] overflow-hidden shadow-sm border border-gray-100 hover:shadow-2xl hover:-translate-y-2 transition-all duration-500 group">
                    <div className="aspect-square bg-gray-50 relative overflow-hidden">
                      <img src={item.imageData} alt={item.english} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                      <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end transform translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all">
                         <span className="text-[10px] font-mono text-white/80 bg-black/40 backdrop-blur-md px-2 py-1 rounded-lg">
                          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                    <div className="p-6 space-y-4">
                      <div className="space-y-1">
                        <h3 className="text-2xl font-black text-gray-900 leading-tight">{item.english}</h3>
                        <div className="flex items-center gap-2">
                          <p className="text-blue-600 font-bold text-base">{item.translation}</p>
                          <span className="text-[9px] font-black text-gray-300 uppercase tracking-widest">{item.targetLanguage}</span>
                        </div>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <HistoryControl 
                          lang="EN" 
                          onClick={() => speakText(item.english, 'English')} 
                          isActive={isSpeaking === item.english} 
                        />
                        <HistoryControl 
                          lang={item.targetLanguage.substring(0, 2).toUpperCase()} 
                          onClick={() => speakText(item.translation, item.targetLanguage)} 
                          isActive={isSpeaking === item.translation} 
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="py-12 text-center text-gray-400 text-[10px] font-black uppercase tracking-[0.5em] opacity-30 mt-auto">
        Neural Bridge Technology &bull; Prototype V4
      </footer>
    </div>
  );
};

const ActionButton = ({ label, onClick, isActive, variant }: { label: string, onClick: () => void, isActive: boolean, variant: 'light' | 'dark' }) => {
  const styles = {
    light: isActive ? 'bg-blue-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100',
    dark: isActive ? 'bg-indigo-600 text-white shadow-indigo-200 shadow-lg' : 'bg-indigo-600 text-white hover:bg-indigo-700'
  };

  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-center gap-3 px-10 py-5 rounded-[1.5rem] font-black text-xs uppercase tracking-widest transition-all transform active:scale-95 ${styles[variant]}`}
    >
      {isActive ? (
        <div className="flex gap-1">
          <div className="w-1.5 h-4 bg-current rounded-full animate-bounce"></div>
          <div className="w-1.5 h-4 bg-current rounded-full animate-bounce [animation-delay:0.1s]"></div>
          <div className="w-1.5 h-4 bg-current rounded-full animate-bounce [animation-delay:0.2s]"></div>
        </div>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 3a1 1 0 011 1v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" />
          <path d="M14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414z" />
        </svg>
      )}
      {label}
    </button>
  );
};

const HistoryControl = ({ lang, onClick, isActive }: { lang: string, onClick: () => void, isActive: boolean }) => (
  <button
    onClick={onClick}
    className={`flex-1 py-3 rounded-xl text-[10px] font-black tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${
      isActive ? 'bg-blue-600 text-white animate-pulse' : 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-900'
    }`}
  >
    {isActive ? (
      <div className="flex gap-0.5">
        <div className="w-0.5 h-2.5 bg-current rounded-full"></div>
        <div className="w-0.5 h-2.5 bg-current rounded-full"></div>
      </div>
    ) : (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
        <path d="M10 3a1 1 0 011 1v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" />
      </svg>
    )}
    {lang}
  </button>
);

export default App;
