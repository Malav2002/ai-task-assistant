// src/types/index.ts

export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
  aiSuggestions?: string[];
}

export interface ChatMessage {
  id: string;
  message: string;
  response: string;
  timestamp: string;
}

export interface AIResponse {
  response: string;
  suggestedActions?: Array<{
    type: 'create_task' | 'update_task' | 'delete_task' | 'get_tasks';
    data?: any;
  }>;
  tasks?: Task[];
}

export interface TaskAction {
  type: 'create_task' | 'update_task' | 'delete_task' | 'get_tasks';
  data?: {
    id?: string;
    title?: string;
    description?: string;
    status?: Task['status'];
    priority?: Task['priority'];
    [key: string]: any;
  };
}

export interface WorkerEnv {
  AI: Ai;
  TASK_MEMORY: DurableObjectNamespace;
  CACHE?: KVNamespace;
  ANALYTICS?: AnalyticsEngineDataset;
}

export interface ChatRequest {
  message: string;
}

export interface ChatResponse extends AIResponse {
  sessionId?: string;
}

export interface TaskBreakdownRequest {
  description: string;
}

export interface TaskBreakdownResponse {
  breakdown: string[];
}

export interface APIError {
  error: string;
  details?: string;
}