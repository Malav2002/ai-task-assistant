import { Ai } from '@cloudflare/ai';
import { TaskMemory } from '../durable-objects/task-memory';

export { TaskMemory };

export interface Env {
  AI: Ai;
  TASK_MEMORY: DurableObjectNamespace;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 200, headers: corsHeaders });
    }

    // Get Durable Object
    const durableObjectId = env.TASK_MEMORY.idFromName('default-session');
    const durableObject = env.TASK_MEMORY.get(durableObjectId);

    // API Routes - Fixed routing logic
    if (url.pathname.startsWith('/api/')) {
      const apiPath = url.pathname.substring(5); // Remove '/api/' prefix
      
      // Chat endpoint
      if (apiPath === 'chat' && request.method === 'POST') {
        try {
          const { message } = await request.json();
          
          // Get current tasks
          const tasksResponse = await durableObject.fetch(new Request('http://localhost/tasks'));
          const tasks = await tasksResponse.json();

          // Process with AI
          const aiResponse = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
            messages: [
              {
                role: 'system',
                content: 'You are a helpful task management assistant. Help users create, update, and organize tasks. If they want to create a task, respond with: CREATE_TASK: [task title] | [description] | [priority: low/medium/high]. Keep responses friendly and concise.'
              },
              {
                role: 'user', 
                content: `Current tasks: ${JSON.stringify(tasks)}. User message: ${message}`
              }
            ],
            max_tokens: 200
          });

          let response = aiResponse.response || 'I can help you manage your tasks!';

          // Check if AI wants to create a task
          if (response.includes('CREATE_TASK:')) {
            const taskMatch = response.match(/CREATE_TASK:\s*([^|]+)\|([^|]*)\|([^|]*)/);
            if (taskMatch) {
              const [, title, description, priority] = taskMatch.map(s => s.trim());
              
              // Create the task
              await durableObject.fetch(new Request('http://localhost/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title,
                  description,
                  priority: priority.includes('high') ? 'high' : priority.includes('low') ? 'low' : 'medium'
                })
              }));

              response = `Great! I've created a new task: "${title}" with ${priority || 'medium'} priority.${description ? ' Description: ' + description : ''}`;
            }
          }

          return new Response(JSON.stringify({ response }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        } catch (error) {
          return new Response(JSON.stringify({ response: 'Sorry, there was an error processing your request.' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }

      // Tasks endpoint - Forward all task requests to Durable Object
      if (apiPath === 'tasks') {
        try {
          // Create a new request with the correct URL for the Durable Object
          const doRequest = new Request('http://localhost/tasks', {
            method: request.method,
            headers: request.headers,
            body: request.method === 'GET' ? null : request.body
          });

          const response = await durableObject.fetch(doRequest);
          
          return new Response(response.body, {
            status: response.status,
            headers: { 
              ...corsHeaders, 
              'Content-Type': 'application/json'
            }
          });
        } catch (error) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }

      // If no API route matches, return 404
      return new Response(JSON.stringify({ error: 'API endpoint not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Main chat interface (same as before)
    return new Response(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>AI Task Assistant</title>
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: #000;
              color: #fff;
              height: 100vh;
              overflow: hidden;
            }
            
            .container {
              display: grid;
              grid-template-columns: 1fr 400px;
              height: 100vh;
              background: linear-gradient(135deg, #000 0%, #1a1a1a 100%);
            }
            
            .chat-panel {
              display: flex;
              flex-direction: column;
              border-right: 1px solid #333;
              background: #fff;
              color: #000;
            }
            
            .header {
              padding: 2rem;
              text-align: center;
              border-bottom: 1px solid #eee;
              background: #f8f9fa;
            }
            
            .header h1 {
              font-size: 2rem;
              font-weight: 700;
              margin-bottom: 0.5rem;
              color: #000;
            }
            
            .header p {
              color: #666;
              font-size: 1rem;
            }
            
            .chat-messages {
              flex: 1;
              padding: 1.5rem;
              overflow-y: auto;
              background: #fff;
              scroll-behavior: smooth;
            }
            
            .message {
              margin-bottom: 1.5rem;
              max-width: 85%;
              animation: fadeIn 0.3s ease-in;
            }
            
            .message.user {
              margin-left: auto;
            }
            
            .message.user .message-content {
              background: #000;
              color: #fff;
            }
            
            .message.assistant .message-content {
              background: #f1f3f4;
              color: #000;
            }
            
            .message-content {
              padding: 1rem 1.25rem;
              border-radius: 1.5rem;
              word-wrap: break-word;
              line-height: 1.5;
              box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }
            
            .message-sender {
              font-size: 0.75rem;
              font-weight: 600;
              margin-bottom: 0.5rem;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            
            .user .message-sender {
              text-align: right;
              color: #666;
            }
            
            .assistant .message-sender {
              color: #666;
            }
            
            .chat-input {
              padding: 1.5rem;
              background: #f8f9fa;
              border-top: 1px solid #eee;
              display: flex;
              gap: 0.75rem;
              align-items: center;
            }
            
            .chat-input input {
              flex: 1;
              padding: 0.875rem 1.25rem;
              border: 1px solid #ddd;
              border-radius: 2rem;
              font-size: 1rem;
              background: #fff;
              color: #000;
              outline: none;
              transition: border-color 0.2s;
            }
            
            .chat-input input:focus {
              border-color: #000;
            }
            
            .chat-input input::placeholder {
              color: #999;
            }
            
            .send-button {
              padding: 0.875rem 1.5rem;
              background: #000;
              color: #fff;
              border: none;
              border-radius: 2rem;
              cursor: pointer;
              font-weight: 600;
              transition: background-color 0.2s;
              min-width: 80px;
            }
            
            .send-button:hover {
              background: #333;
            }
            
            .send-button:disabled {
              background: #ccc;
              cursor: not-allowed;
            }
            
            .tasks-panel {
              background: #1a1a1a;
              display: flex;
              flex-direction: column;
              border-left: 1px solid #333;
            }
            
            .tasks-header {
              padding: 2rem;
              border-bottom: 1px solid #333;
            }
            
            .tasks-header h3 {
              font-size: 1.25rem;
              font-weight: 600;
              color: #fff;
              margin-bottom: 0.5rem;
            }
            
            .task-count {
              color: #999;
              font-size: 0.875rem;
            }
            
            .tasks-list {
              flex: 1;
              padding: 1rem;
              overflow-y: auto;
            }
            
            .task-item {
              background: #2a2a2a;
              border: 1px solid #333;
              border-radius: 0.75rem;
              padding: 1.25rem;
              margin-bottom: 1rem;
              transition: all 0.2s;
              cursor: pointer;
            }
            
            .task-item:hover {
              background: #333;
              border-color: #555;
            }
            
            .task-title {
              font-weight: 600;
              color: #fff;
              margin-bottom: 0.5rem;
              font-size: 1rem;
            }
            
            .task-description {
              color: #ccc;
              font-size: 0.875rem;
              margin-bottom: 1rem;
              line-height: 1.4;
            }
            
            .task-meta {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 0.75rem;
            }
            
            .task-priority {
              padding: 0.25rem 0.75rem;
              border-radius: 1rem;
              font-weight: 600;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            
            .priority-high {
              background: #ff4444;
              color: #fff;
            }
            
            .priority-medium {
              background: #ffaa00;
              color: #000;
            }
            
            .priority-low {
              background: #44ff44;
              color: #000;
            }
            
            .task-date {
              color: #666;
            }
            
            .no-tasks {
              text-align: center;
              color: #666;
              font-style: italic;
              padding: 2rem;
            }
            
            .error-message {
              background: #ff4444;
              color: #fff;
              padding: 1rem;
              border-radius: 0.5rem;
              margin: 1rem;
              text-align: center;
            }
            
            @keyframes fadeIn {
              from { opacity: 0; transform: translateY(10px); }
              to { opacity: 1; transform: translateY(0); }
            }
            
            .typing-indicator {
              display: none;
              padding: 1rem 1.25rem;
              color: #666;
              font-style: italic;
            }
            
            @media (max-width: 768px) {
              .container {
                grid-template-columns: 1fr;
                grid-template-rows: 1fr 300px;
              }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="chat-panel">
              <div class="header">
                <h1>🤖 AI Task Assistant</h1>
                <p>Chat naturally to manage your tasks efficiently</p>
              </div>
              
              <div id="messages" class="chat-messages">
                <div class="message assistant">
                  <div class="message-sender">Assistant</div>
                  <div class="message-content">
                    Hello! I'm your AI task assistant. You can say things like:
                    <br><br>
                    • "Create a task to prepare for the meeting"<br>
                    • "Add a high priority task to buy groceries"<br>
                    • "Show me my tasks"
                  </div>
                </div>
              </div>
              
              <div class="typing-indicator" id="typingIndicator">
                Assistant is typing...
              </div>
              
              <div class="chat-input">
                <input 
                  id="messageInput" 
                  type="text" 
                  placeholder="Type your message here..."
                  onkeypress="if(event.key==='Enter') sendMessage()"
                  autocomplete="off"
                >
                <button class="send-button" onclick="sendMessage()" id="sendButton">
                  Send
                </button>
              </div>
            </div>
            
            <div class="tasks-panel">
              <div class="tasks-header">
                <h3>Your Tasks</h3>
                <div class="task-count" id="taskCount">Loading...</div>
              </div>
              <div class="tasks-list" id="tasksList">
                <div class="no-tasks">Loading tasks...</div>
              </div>
            </div>
          </div>

          <script>
            let isLoading = false;

            async function sendMessage() {
              if (isLoading) return;
              
              const input = document.getElementById('messageInput');
              const sendButton = document.getElementById('sendButton');
              const typingIndicator = document.getElementById('typingIndicator');
              
              const message = input.value.trim();
              if (!message) return;

              // Add user message
              addMessage(message, 'user');
              input.value = '';
              
              // Show loading state
              isLoading = true;
              sendButton.disabled = true;
              sendButton.textContent = 'Sending...';
              typingIndicator.style.display = 'block';

              try {
                const response = await fetch('/api/chat', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ message })
                });

                const data = await response.json();
                addMessage(data.response, 'assistant');
                
                // Refresh tasks
                setTimeout(() => loadTasks(), 500);
                
              } catch (error) {
                addMessage('Sorry, there was an error: ' + error.message, 'assistant');
              } finally {
                // Reset loading state
                isLoading = false;
                sendButton.disabled = false;
                sendButton.textContent = 'Send';
                typingIndicator.style.display = 'none';
                input.focus();
              }
            }

            function addMessage(text, sender) {
              const messages = document.getElementById('messages');
              const div = document.createElement('div');
              div.className = 'message ' + sender;
              
              div.innerHTML = \`
                <div class="message-sender">\${sender === 'user' ? 'You' : 'Assistant'}</div>
                <div class="message-content">\${text}</div>
              \`;
              
              messages.appendChild(div);
              messages.scrollTop = messages.scrollHeight;
            }

            async function loadTasks() {
              try {
                const response = await fetch('/api/tasks');
                
                if (!response.ok) {
                  throw new Error('Failed to load tasks');
                }
                
                const tasks = await response.json();
                const tasksList = document.getElementById('tasksList');
                const taskCount = document.getElementById('taskCount');
                
                taskCount.textContent = \`\${tasks.length} task\${tasks.length !== 1 ? 's' : ''}\`;
                
                if (tasks.length === 0) {
                  tasksList.innerHTML = '<div class="no-tasks">No tasks yet. Create some by chatting with the assistant!</div>';
                  return;
                }

                tasksList.innerHTML = tasks.map(task => \`
                  <div class="task-item">
                    <div class="task-title">\${escapeHtml(task.title)}</div>
                    \${task.description ? \`<div class="task-description">\${escapeHtml(task.description)}</div>\` : ''}
                    <div class="task-meta">
                      <span class="task-priority priority-\${task.priority}">\${task.priority}</span>
                      <span class="task-date">\${new Date(task.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                \`).join('');
                
              } catch (error) {
                console.error('Error loading tasks:', error);
                const tasksList = document.getElementById('tasksList');
                const taskCount = document.getElementById('taskCount');
                
                taskCount.textContent = 'Error loading tasks';
                tasksList.innerHTML = '<div class="error-message">Failed to load tasks. Please refresh the page.</div>';
              }
            }

            function escapeHtml(text) {
              const div = document.createElement('div');
              div.textContent = text;
              return div.innerHTML;
            }

            // Initialize
            document.addEventListener('DOMContentLoaded', () => {
              loadTasks();
              document.getElementById('messageInput').focus();
            });
          </script>
        </body>
      </html>
    `, {
      headers: { ...corsHeaders, 'Content-Type': 'text/html; charset=utf-8' }
    });
  },
};
