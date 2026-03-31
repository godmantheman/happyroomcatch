/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { Pencil, RotateCcw, Play, Trophy, Timer, Brain, AlertCircle, CheckCircle2, ChevronRight } from 'lucide-react';

// --- Constants & Types ---

const STAGES = [
  { id: 1, time: 60, difficulty: "Expert", personality: "당신은 세계 최고의 그림 맞추기 전문가입니다. 아주 작은 단서로도 정답을 정확히 유추해냅니다." },
  { id: 2, time: 50, difficulty: "Casual", personality: "당신은 평범한 사람입니다. 그림을 보고 상식적인 수준에서 정답을 유추합니다." },
  { id: 3, time: 40, difficulty: "Distracted", personality: "당신은 지금 매우 졸리고 딴생각이 많습니다. 그림을 보고 엉뚱한 추측을 자주 섞어서 말합니다." },
  { id: 4, time: 30, difficulty: "Confused", personality: "당신은 그림을 잘 모르는 어린아이입니다. 그림의 형태를 보고 아주 단순하거나 엉뚱한 것들로 착각하곤 합니다." },
  { id: 5, time: 20, difficulty: "Dumb", personality: "당신은 지금 제정신이 아닙니다. 그림을 보고 전혀 상관없는 헛소리를 하거나, 아주 멍청한 오답만을 말합니다. 정답을 맞추기가 매우 힘듭니다." },
];

const TARGET_WORDS = [
  "고양이", "자동차", "피자", "태양", "나무", "집", "안경", "우산", "사과", "바나나",
  "자전거", "구름", "물고기", "꽃", "모자", "별", "달", "눈사람", "나비", "비행기"
];

type GameState = 'START' | 'PLAYING' | 'SUCCESS' | 'FAILURE' | 'GAME_OVER';

// --- Components ---

export default function App() {
  const [gameState, setGameState] = useState<GameState>('START');
  const [stageIndex, setStageIndex] = useState(0);
  const [targetWord, setTargetWord] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [aiGuess, setAiGuess] = useState("");
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [score, setScore] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const aiIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const currentStage = STAGES[Math.min(stageIndex, STAGES.length - 1)];

  // --- Game Logic ---

  const startGame = useCallback(() => {
    const randomWord = TARGET_WORDS[Math.floor(Math.random() * TARGET_WORDS.length)];
    setTargetWord(randomWord);
    setGameState('PLAYING');
    setTimeLeft(currentStage.time);
    setAiGuess("그림을 그려보세요!");
    
    // Clear canvas
    setTimeout(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }
    }, 0);
  }, [currentStage, stageIndex]);

  const nextStage = () => {
    setStageIndex(prev => prev + 1);
    setGameState('START');
  };

  const resetGame = () => {
    setStageIndex(0);
    setScore(0);
    setGameState('START');
  };

  // --- AI Logic ---

  const getAiGuess = async () => {
    if (gameState !== 'PLAYING' || isAiThinking) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsAiThinking(true);
    try {
      const imageData = canvas.toDataURL('image/png').split(',')[1];
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const prompt = `
        ${currentStage.personality}
        사용자가 캔버스에 그린 그림을 분석하여 무엇인지 한 단어로 맞춰보세요.
        
        규칙:
        1. 반드시 한국어 단어 하나만 대답하세요. (예: 사과, 자동차)
        2. 만약 그림이 정답인 "${targetWord}"와 조금이라도 닮았다면, 당신의 성격(난이도)에 따라 정답을 맞추거나 엉뚱한 오답을 말하세요.
        3. 스테이지가 높을수록(난이도가 낮을수록) 정답을 맞추기보다는 그림의 일부분만 보고 엉뚱한 추측을 하세요.
        4. 대답에 마침표나 설명은 생략하고 단어만 출력하세요.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: "image/png", data: imageData } }
            ]
          }
        ],
      });

      const guess = response.text?.trim().replace(/[.!?]/g, "") || "음...";
      setAiGuess(guess);

      if (guess === targetWord) {
        setGameState('SUCCESS');
        setScore(prev => prev + (timeLeft * (stageIndex + 1)));
      }
    } catch (error) {
      console.error("AI Error:", error);
    } finally {
      setIsAiThinking(false);
    }
  };

  // --- Effects ---

  useEffect(() => {
    if (gameState === 'PLAYING') {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            setGameState('FAILURE');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      aiIntervalRef.current = setInterval(() => {
        getAiGuess();
      }, 4000); // Guess every 4 seconds
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      if (aiIntervalRef.current) clearInterval(aiIntervalRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (aiIntervalRef.current) clearInterval(aiIntervalRef.current);
    };
  }, [gameState, targetWord]);

  // --- Canvas Handlers ---

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    isDrawing.current = true;
    const pos = getPos(e);
    lastPos.current = pos;
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pos = getPos(e);
    ctx.beginPath();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
  };

  const stopDrawing = () => {
    isDrawing.current = false;
  };

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    // Get raw client coordinates
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    
    // Scale coordinates based on the ratio of internal resolution to displayed size
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  // --- Render Helpers ---

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-[#1a1a1a] font-sans selection:bg-orange-100">
      <main className="max-w-2xl mx-auto px-4 py-8 md:py-12 flex flex-col min-h-screen">
        
        {/* Header */}
        <header className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-orange-200">
              <Brain size={24} />
            </div>
            <div>
              <h1 className="font-bold text-xl tracking-tight">AI 캐치마인드</h1>
              <p className="text-xs text-gray-500 font-medium uppercase tracking-widest">Stage {currentStage.id} • {currentStage.difficulty}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-400 font-bold uppercase">Total Score</p>
            <p className="text-2xl font-black text-orange-600">{score.toLocaleString()}</p>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {gameState === 'START' && (
            <motion.section 
              key="start"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 flex flex-col items-center justify-center text-center space-y-8"
            >
              <div className="space-y-4">
                <h2 className="text-4xl md:text-5xl font-black leading-tight">
                  AI가 점점 <br />
                  <span className="text-orange-500 italic underline decoration-wavy underline-offset-8">멍청해집니다.</span>
                </h2>
                <p className="text-gray-500 max-w-sm mx-auto">
                  스테이지가 올라갈수록 AI의 지능은 낮아지고 시간은 촉박해집니다. 당신의 그림 실력으로 AI를 설득하세요!
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center gap-2">
                  <Timer className="text-orange-500" size={20} />
                  <span className="text-xs font-bold text-gray-400 uppercase">Time Limit</span>
                  <span className="text-xl font-bold">{currentStage.time}s</span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center gap-2">
                  <Brain className="text-orange-500" size={20} />
                  <span className="text-xs font-bold text-gray-400 uppercase">AI IQ</span>
                  <span className="text-xl font-bold">{120 - (stageIndex * 25)}</span>
                </div>
              </div>

              <button 
                onClick={startGame}
                className="group relative w-full max-w-sm bg-[#1a1a1a] text-white py-5 rounded-2xl font-bold text-xl flex items-center justify-center gap-3 hover:bg-orange-500 transition-all duration-300 shadow-xl shadow-gray-200 hover:shadow-orange-200 active:scale-95"
              >
                <Play size={24} fill="currentColor" />
                스테이지 {currentStage.id} 시작
              </button>
            </motion.section>
          )}

          {gameState === 'PLAYING' && (
            <motion.section 
              key="playing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col gap-6"
            >
              {/* Game Info Bar */}
              <div className="flex justify-between items-end">
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-orange-500 uppercase tracking-[0.2em]">Target to Draw</span>
                  <h3 className="text-3xl font-black">{targetWord}</h3>
                </div>
                <div className={`flex items-center gap-2 px-4 py-2 rounded-full font-mono font-bold text-xl ${timeLeft < 10 ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-gray-100 text-gray-700'}`}>
                  <Timer size={20} />
                  {timeLeft}s
                </div>
              </div>

              {/* Canvas Area */}
              <div className="relative group">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={600}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full aspect-square bg-white rounded-[2rem] border-4 border-[#1a1a1a] shadow-2xl cursor-crosshair touch-none"
                />
                <button 
                  onClick={clearCanvas}
                  className="absolute bottom-6 right-6 p-4 bg-white border-2 border-[#1a1a1a] rounded-2xl hover:bg-gray-50 transition-colors shadow-lg active:scale-90"
                  title="Clear Canvas"
                >
                  <RotateCcw size={24} />
                </button>
              </div>

              {/* AI Guessing Box */}
              <div className="bg-white p-6 rounded-[2rem] border-2 border-gray-100 shadow-xl flex items-center gap-6">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${isAiThinking ? 'bg-orange-100 text-orange-500 animate-bounce' : 'bg-gray-100 text-gray-400'}`}>
                  <Brain size={32} />
                </div>
                <div className="flex-1">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">AI's Current Guess</span>
                  <p className="text-xl font-bold italic text-gray-800">
                    "{aiGuess}"
                  </p>
                </div>
                {isAiThinking && (
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                )}
              </div>
            </motion.section>
          )}

          {gameState === 'SUCCESS' && (
            <motion.section 
              key="success"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex flex-col items-center justify-center text-center space-y-8"
            >
              <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center shadow-lg shadow-green-50">
                <CheckCircle2 size={48} />
              </div>
              <div className="space-y-2">
                <h2 className="text-4xl font-black">정답입니다!</h2>
                <p className="text-gray-500">AI가 당신의 그림을 이해했습니다.</p>
              </div>
              
              <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm w-full max-w-xs">
                <p className="text-xs font-bold text-gray-400 uppercase mb-1">Time Bonus</p>
                <p className="text-3xl font-black text-green-600">+{timeLeft * (stageIndex + 1)}</p>
              </div>

              <button 
                onClick={stageIndex < STAGES.length - 1 ? nextStage : () => setGameState('GAME_OVER')}
                className="w-full max-w-sm bg-[#1a1a1a] text-white py-5 rounded-2xl font-bold text-xl flex items-center justify-center gap-3 hover:bg-green-600 transition-all shadow-xl active:scale-95"
              >
                {stageIndex < STAGES.length - 1 ? '다음 스테이지로' : '결과 보기'}
                <ChevronRight size={24} />
              </button>
            </motion.section>
          )}

          {gameState === 'FAILURE' && (
            <motion.section 
              key="failure"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex flex-col items-center justify-center text-center space-y-8"
            >
              <div className="w-24 h-24 bg-red-100 text-red-600 rounded-full flex items-center justify-center shadow-lg shadow-red-50">
                <AlertCircle size={48} />
              </div>
              <div className="space-y-2">
                <h2 className="text-4xl font-black">시간 초과!</h2>
                <p className="text-gray-500">AI가 정답을 맞추지 못했습니다.</p>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm w-full max-w-xs">
                <p className="text-xs font-bold text-gray-400 uppercase mb-1">Target Word was</p>
                <p className="text-2xl font-black text-red-600">{targetWord}</p>
              </div>

              <button 
                onClick={() => setGameState('GAME_OVER')}
                className="w-full max-w-sm bg-[#1a1a1a] text-white py-5 rounded-2xl font-bold text-xl flex items-center justify-center gap-3 hover:bg-red-600 transition-all shadow-xl active:scale-95"
              >
                게임 종료
              </button>
            </motion.section>
          )}

          {gameState === 'GAME_OVER' && (
            <motion.section 
              key="gameover"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex-1 flex flex-col items-center justify-center text-center space-y-8"
            >
              <div className="w-24 h-24 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center shadow-lg shadow-orange-50">
                <Trophy size={48} />
              </div>
              <div className="space-y-2">
                <h2 className="text-5xl font-black">최종 점수</h2>
                <p className="text-6xl font-black text-orange-500">{score.toLocaleString()}</p>
              </div>

              <div className="space-y-1">
                <p className="text-gray-500 font-medium">도달한 스테이지: {stageIndex + 1}</p>
                <p className="text-gray-400 text-sm italic">AI가 당신의 예술 세계를 이해하기엔 너무 멍청했나 보네요.</p>
              </div>

              <button 
                onClick={resetGame}
                className="w-full max-w-sm bg-[#1a1a1a] text-white py-5 rounded-2xl font-bold text-xl flex items-center justify-center gap-3 hover:bg-orange-500 transition-all shadow-xl active:scale-95"
              >
                처음부터 다시하기
                <RotateCcw size={24} />
              </button>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Footer Info */}
        <footer className="mt-auto pt-12 text-center">
          <div className="inline-flex items-center gap-4 px-6 py-3 bg-white rounded-full border border-gray-100 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">AI Engine Active</span>
            </div>
            <div className="w-px h-4 bg-gray-100" />
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Gemini 3 Flash</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
