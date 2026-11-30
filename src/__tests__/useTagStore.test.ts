import { describe, it, expect, beforeEach } from 'vitest';
import { useTagStore, migrateTagState, TAGS_STORAGE_KEY } from '../store/useTagStore';
import { migrateTaskState, useTaskStore, TASKS_STORAGE_KEY } from '../store/useTaskStore';
import { useSessionStore } from '../store/useSessionStore';

describe('useTagStore', () => {
  beforeEach(() => {
    useTagStore.setState({ tags: [] });
    useTaskStore.setState({ tasks: [], activeTaskId: null });
    useSessionStore.setState({ sessions: [] });
  });

  it('creates, renames and recolours tags; rejects duplicates and empty names', () => {
    const id = useTagStore.getState().addTag('  Deep   work ', 'blue')!;
    expect(useTagStore.getState().tags).toEqual([{ id, name: 'Deep work', color: 'blue' }]);
    expect(useTagStore.getState().addTag('deep work')).toBeNull();
    expect(useTagStore.getState().addTag('   ')).toBeNull();

    const other = useTagStore.getState().addTag('Thesis')!;
    expect(useTagStore.getState().renameTag(other, 'DEEP WORK')).toBe(false);
    expect(useTagStore.getState().renameTag(other, 'Thesis 2')).toBe(true);
    useTagStore.getState().setTagColor(other, 'pink');
    expect(useTagStore.getState().tags[1]).toMatchObject({ name: 'Thesis 2', color: 'pink' });
  });

  it('assigns tags to tasks and removes a deleted tag everywhere', () => {
    const work = useTagStore.getState().addTag('Work')!;
    const home = useTagStore.getState().addTag('Home')!;
    useTaskStore.getState().addTask('Task', 1);
    const taskId = useTaskStore.getState().tasks[0].id;
    useTaskStore.getState().setTaskTags(taskId, [work, home, work]);
    expect(useTaskStore.getState().tasks[0].tagIds).toEqual([work, home]);
    useSessionStore.setState({
      sessions: [{ id: 's', start: 0, end: 1, mode: 'pomodoro', durationSec: 1, outcome: 'completed', tagIds: [work] }],
    });

    useTagStore.getState().deleteTag(work);
    expect(useTagStore.getState().tags.map((t) => t.id)).toEqual([home]);
    expect(useTaskStore.getState().tasks[0].tagIds).toEqual([home]);
    expect(useSessionStore.getState().sessions[0].tagIds).toBeUndefined();

    useTaskStore.getState().setTaskTags(taskId, []);
    expect('tagIds' in useTaskStore.getState().tasks[0]).toBe(false);
  });

  it('hydrates v0 task data (no tagIds) and drops invalid tags', async () => {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify({
      state: { tasks: [{ id: 'a', title: 'Old', completed: false, estPomodoros: 1, actPomodoros: 0 }], activeTaskId: null },
      version: 0,
    }));
    await useTaskStore.persist.rehydrate();
    expect(useTaskStore.getState().tasks).toEqual([expect.objectContaining({ id: 'a', title: 'Old', completed: false, estPomodoros: 1, actPomodoros: 0 })]);

    localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify({
      state: { tags: [{ id: 'x', name: 'Ok', color: 'teal' }, { id: 'y', name: 'Bad', color: '#ff0000' }] },
      version: 1,
    }));
    await useTagStore.persist.rehydrate();
    expect(useTagStore.getState().tags).toEqual([{ id: 'x', name: 'Ok', color: 'teal' }]);
    localStorage.clear();
  });

  it('migrations tolerate garbage', () => {
    expect(migrateTaskState(undefined, 0)).toEqual({});
    expect(migrateTagState('x', 0)).toEqual({});
  });
});
