export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

export class TaskMemory {
  private state: DurableObjectState;
  private tasks: Map<string, Task>;

  constructor(state: DurableObjectState, env: any) {
    this.state = state;
    this.tasks = new Map();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    
    // Load tasks from storage
    await this.loadTasks();

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 200, headers: corsHeaders });
    }

    try {
      // GET /tasks - Return all tasks
      if (request.method === 'GET' && url.pathname === '/tasks') {
        const tasksArray = Array.from(this.tasks.values());
        return new Response(JSON.stringify(tasksArray), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // POST /tasks - Create new task
      if (request.method === 'POST' && url.pathname === '/tasks') {
        const taskData = await request.json();
        
        const task: Task = {
          id: crypto.randomUUID(),
          title: taskData.title || 'Untitled Task',
          description: taskData.description || '',
          status: 'pending',
          priority: taskData.priority || 'medium',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        this.tasks.set(task.id, task);
        await this.saveTasks();

        return new Response(JSON.stringify(task), {
          status: 201,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // If no route matches, return 404
      return new Response(JSON.stringify({ error: 'Not Found' }), { 
        status: 404, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
      
    } catch (error) {
      console.error('Durable Object error:', error);
      return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
  }

  private async loadTasks(): Promise<void> {
    try {
      const stored = await this.state.storage.get('tasks');
      if (stored) {
        // Convert stored object back to Map
        this.tasks = new Map(Object.entries(stored as Record<string, Task>));
      }
    } catch (error) {
      console.error('Error loading tasks:', error);
      this.tasks = new Map(); // Initialize empty if loading fails
    }
  }

  private async saveTasks(): Promise<void> {
    try {
      // Convert Map to plain object for storage
      const tasksObj = Object.fromEntries(this.tasks);
      await this.state.storage.put('tasks', tasksObj);
    } catch (error) {
      console.error('Error saving tasks:', error);
    }
  }
}

export default TaskMemory;
