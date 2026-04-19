#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { TMetricClient } from './tmetric-client.js';

// Get API token from environment
const TMETRIC_API_TOKEN = process.env.TMETRIC_API_TOKEN;

if (!TMETRIC_API_TOKEN) {
  console.error('Error: TMETRIC_API_TOKEN environment variable is required');
  process.exit(1);
}

// Initialize TMetric client
const tmetricClient = new TMetricClient(TMETRIC_API_TOKEN);

// Initialize MCP server
const server = new Server(
  {
    name: 'tmetric-minimal-mcp',
    version: '2.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'list_tmetric_projects',
        description: 'Get list of available TMetric projects for time tracking',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_current_timer',
        description: 'Check if a timer is currently running and get its details',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'start_timer',
        description: 'Start time tracking on a project and task. Will fail if another timer is already running.',
        inputSchema: {
          type: 'object',
          properties: {
            project_id: {
              type: 'number',
              description: 'TMetric project ID',
            },
            task_name: {
              type: 'string',
              description: 'Name of the task (e.g., "Issue #123: Fix bug")',
            },
            task_url: {
              type: 'string',
              description: 'Optional GitLab issue URL for integration',
            },
          },
          required: ['project_id', 'task_name'],
        },
      },
      {
        name: 'stop_timer',
        description: 'Stop the currently running timer and return time spent',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_time_entries',
        description: 'Get time entries for a date range, optionally filtered by project or client',
        inputSchema: {
          type: 'object',
          properties: {
            start_date: {
              type: 'string',
              description: 'Start date in YYYY-MM-DD format',
            },
            end_date: {
              type: 'string',
              description: 'End date in YYYY-MM-DD format',
            },
            project_id: {
              type: 'number',
              description: 'Optional TMetric project ID to filter by',
            },
            client_id: {
              type: 'number',
              description: 'Optional client ID to filter by',
            },
          },
          required: ['start_date', 'end_date'],
        },
      },
      {
        name: 'get_tasks',
        description: 'Get list of tasks, optionally filtered by project, client, status or source',
        inputSchema: {
          type: 'object',
          properties: {
            project_list: {
              type: 'array',
              items: { type: 'number' },
              description: 'Optional list of project IDs to filter by',
            },
            client_list: {
              type: 'array',
              items: { type: 'number' },
              description: 'Optional list of client IDs to filter by',
            },
            completed: {
              type: 'boolean',
              description: 'Filter by completion status: false = pending, true = done',
            },
            source: {
              type: 'string',
              enum: ['internal', 'external', 'all'],
              description: 'Filter by task source',
            },
          },
        },
      },
      {
        name: 'create_task',
        description: 'Create a new internal task in a TMetric project',
        inputSchema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Task name',
            },
            project_id: {
              type: 'number',
              description: 'TMetric project ID',
            },
            description: {
              type: 'string',
              description: 'Optional task description',
            },
            assignee_id: {
              type: 'number',
              description: 'Optional user ID to assign the task to',
            },
            is_completed: {
              type: 'boolean',
              description: 'Optional completion status (default false)',
            },
          },
          required: ['name', 'project_id'],
        },
      },
      {
        name: 'delete_time_entry',
        description: 'Delete a time entry. Mode "current" deletes active timer only, "last" deletes most recent entry (with 5-min safety window).',
        inputSchema: {
          type: 'object',
          properties: {
            mode: {
              type: 'string',
              enum: ['current', 'last'],
              description: 'Deletion mode: "current" for active timer only, "last" for most recent entry',
              default: 'current',
            },
          },
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'list_tmetric_projects': {
        const result = await tmetricClient.listProjects();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case 'get_current_timer': {
        const result = await tmetricClient.getCurrentTimer();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case 'start_timer': {
        const { project_id, task_name, task_url } = args as {
          project_id: number;
          task_name: string;
          task_url?: string;
        };

        const result = await tmetricClient.startTimer(
          project_id,
          task_name,
          task_url
        );

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case 'stop_timer': {
        const result = await tmetricClient.stopTimer();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case 'get_time_entries': {
        const { start_date, end_date, project_id, client_id } = args as {
          start_date: string;
          end_date: string;
          project_id?: number;
          client_id?: number;
        };
        const result = await tmetricClient.getTimeEntries(start_date, end_date, project_id, client_id);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_tasks': {
        const { project_list, client_list, completed, source } = args as {
          project_list?: number[];
          client_list?: number[];
          completed?: boolean;
          source?: 'internal' | 'external' | 'all';
        };
        const result = await tmetricClient.getTasks(project_list, client_list, completed, source);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'create_task': {
        const { name, project_id, description, assignee_id, is_completed } = args as {
          name: string;
          project_id: number;
          description?: string;
          assignee_id?: number;
          is_completed?: boolean;
        };
        const result = await tmetricClient.createTask(name, project_id, description, assignee_id, is_completed);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'delete_time_entry': {
        const { mode } = args as { mode?: 'current' | 'last' };
        const result = await tmetricClient.deleteTimeEntry(mode);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error: any) {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: false,
              error: 'INTERNAL_ERROR',
              message: error.message,
            },
            null,
            2
          ),
        },
      ],
      isError: true,
    };
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('TMetric Minimal MCP server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
