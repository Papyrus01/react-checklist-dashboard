import { useState, useEffect } from 'react';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers';
import './App.css';

// Функция для Drag & Drop.
function SortableTask({ task, isEditing, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ 
    id: task.id,
    disabled: isEditing 
  });
  
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: isDragging ? 999 : 'auto', 
    opacity: isDragging ? 0 : 1,
  };

  return (
    <li 
      ref={setNodeRef} 
      style={style} 
      className="sortable-item"
      // Применяем listeners и attributes только если не редактируем
      {...(!isEditing ? { ...attributes, ...listeners } : {})}
    >
      {children}
    </li>
  );
}

/**
 * Главненствующий компонент приложения Чеклист,
 * управляющий состоянием задач, темой и интерфейсом.
 */
function App() {
  // --- ОСНОВНЫЕ ДАННЫЕ ---
  // Инициализация задач из localStorage. Если данных нет, создается пустой массив.
  const [tasks, setTasks] = useState(() => {
    const saved = localStorage.getItem('my-checklist-tasks');
    return saved ? JSON.parse(saved) : [];
  });
  
  // --- СОСТОЯНИЯ ДЛЯ ФОРМЫ СОЗДАНИЯ ЗАДАЧИ ---
  // Хранение текста новой задачи, дедлайн и массив подзадач.
  const [inputValue, setInputValue] = useState('');
  const [deadlineValue, setDeadlineValue] = useState('');
  
  // --- СОСТОЯНИЯ ДЛЯ РЕДАКТИРОВАНИЯ И ФИЛЬТРАЦИИ ---
  // editingId - ID задачи, которая сейчас редактируется.
  // filter - текущий фильтр (all, active, completed).
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [filter, setFilter] = useState('all');
  
  // --- СОСТОЯНИЯ ДЛЯ ТЕМЫ И РАСКРЫТИЯ ПОДЗАДАЧ ---
  // theme - текущая тема (светлая/темная).
  // expandedTasks - объект, хранящий ID раскрытых задач для отображения подзадач.
  // subtaskInputs - объект для хранения текста новых подзадач в раскрытых задачах.
  const [theme, setTheme] = useState(() => localStorage.getItem('my-checklist-theme') || 'dark');
  const [newSubtasks, setNewSubtasks] = useState([]);

  const [expandedTasks, setExpandedTasks] = useState({});
  const [subtaskInputs, setSubtaskInputs] = useState({});

  const [activeId, setActiveId] = useState(null);

  // Drag & Drop. Настройка сенсоров для мыши и клавиатуры.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // --- СИНХРОНИЗИРУЮЩИЕ ЭФФЕКТЫ ---
  // Сохранение массива задач в localStorage при каждом его изменении.
  useEffect(() => {
    localStorage.setItem('my-checklist-tasks', JSON.stringify(tasks));
  }, [tasks]);

  // Сохранение темы и применение класса к body при изменении темы.
  useEffect(() => {
    localStorage.setItem('my-checklist-theme', theme);
    document.body.className = theme;
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

  // --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ---
  // Вычисление текущей даты и времени в формате для input[type="datetime-local"].
  const getMinDateTime = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return (new Date(now - offset)).toISOString().slice(0, 16);
  };

  // --- СОЗДАНИЕ ЗАДАЧИ ---
  // Собирание данные формы, их валидация, создание объекта задачи и добавление в массив.
  const addTask = (e) => {
    e.preventDefault();
    if (inputValue.trim() === '') return;
    if (deadlineValue && new Date(deadlineValue) < new Date()) {
      alert("Нельзя установить дедлайн в прошлом!");
      return;
    }

    const formattedSubtasks = newSubtasks
      .filter(text => text.trim() !== '')
      .map((text, index) => ({
        id: Date.now() + index,
        text: text,
        completed: false
      }));

    const newTask = { 
      id: Date.now(), 
      text: inputValue, 
      completed: false, 
      deadline: deadlineValue || null,
      subtasks: formattedSubtasks
    };
    
    setTasks([...tasks, newTask]);
    
    setInputValue('');
    setDeadlineValue('');
    setNewSubtasks([]);
  };

  // --- УПРАВЛЕНИЕ ФОРМОЙ СОЗДАНИЯ ---
  const addNewSubtaskField = () => setNewSubtasks([...newSubtasks, '']);

  const updateNewSubtask = (index, value) => { const updated = [...newSubtasks]; updated[index] = value; setNewSubtasks(updated); };

  const removeNewSubtaskField = (index) => setNewSubtasks(newSubtasks.filter((_, i) => i !== index));

  // --- ОСНОВНЫЕ ДЕЙСТВИЯ С ЗАДАЧЕЙ ---
  const deleteTask = (id) => setTasks(tasks.filter(task => task.id !== id));
  
  const toggleComplete = (id) => setTasks(tasks.map(task => {
    if (task.id === id) {
      const newCompleted = !task.completed;
      const updatedSubtasks = task.subtasks.map(sub => ({ ...sub, completed: newCompleted }));
      return { ...task, completed: newCompleted, subtasks: updatedSubtasks };
    }
    return task;
  }));

  const startEdit = (task) => { setEditingId(task.id); setEditText(task.text); };
  const saveEdit = (id) => {
    if (editText.trim() === '') return;
    setTasks(tasks.map(task => task.id === id ? { ...task, text: editText } : task));
    setEditingId(null);
  };
  const clearCompleted = () => setTasks(tasks.filter(task => !task.completed));

  // --- УПРАВЛЕНИЕ ПОДЗАДАЧАМИ ---
  const toggleExpand = (taskId) => setExpandedTasks(prev => ({ ...prev, [taskId]: !prev[taskId] }));

  const addSubtask = (taskId, e) => {
    e.preventDefault();
    const text = subtaskInputs[taskId]?.trim();
    if (!text) return;
    setTasks(tasks.map(task => task.id === taskId ? { ...task, subtasks: [...task.subtasks, { id: Date.now(), text, completed: false }] } : task));
    setSubtaskInputs(prev => ({ ...prev, [taskId]: '' }));
  };

  const toggleSubtask = (taskId, subId) => setTasks(tasks.map(task => {
    if (task.id === taskId) {
      const updatedSubtasks = task.subtasks.map(sub => sub.id === subId ? { ...sub, completed: !sub.completed } : sub);
      const allCompleted = updatedSubtasks.length > 0 && updatedSubtasks.every(sub => sub.completed);
      return { ...task, subtasks: updatedSubtasks, completed: allCompleted };
    }
    return task;
  }));

  const deleteSubtask = (taskId, subId) => setTasks(tasks.map(task => {
    if (task.id === taskId) {
      const updatedSubtasks = task.subtasks.filter(sub => sub.id !== subId);
      const allCompleted = updatedSubtasks.length > 0 && updatedSubtasks.every(sub => sub.completed);
      return { ...task, subtasks: updatedSubtasks, completed: allCompleted };
    }
    return task;
  }));

  // --- ФИЛЬТРАЦИЯ И СТАТИСТИКА ---
  const filteredTasks = tasks.filter(task => {
    if (filter === 'active') return !task.completed;
    if (filter === 'completed') return task.completed;
    return true;
  });

  // Считывание количества невыполненных задач для футера.
  const activeCount = tasks.filter(task => !task.completed).length;

  // Вычислитель процента выполнения для прогресс-бара.  
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.completed).length;
  const progressPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  // Вычислитель ближайших дедлайнов.
  const upcomingDeadlines = tasks
    .filter(t => t.deadline && !t.completed)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 3);

  // Определение CSS-класса для дедлайна.
  const getDeadlineClass = (deadline, completed) => {
    if (!deadline || completed) return '';
    const now = new Date();
    const due = new Date(deadline);
    if (due < now) return 'deadline-overdue';
    const today = new Date();
    if (due.toDateString() === today.toDateString()) return 'deadline-today';
    return 'deadline-normal';
  };

  // Форматирование даты в удобочитаемый вид.
  const formatDeadline = (deadline) => {
    if (!deadline) return '';
    return new Date(deadline).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  // Drag & Drop обработчик окончания перетаскивания.
  const handleDragEnd = (event) => {
    const { active, over } = event;
    setActiveId(null);
    if (active.id !== over?.id) {
      setTasks((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  // --- РЕНДЕРИНГ КОМПОНЕНТА ---
  return (
    // Главный контейнер дашборда.
    <div className="dashboard-container">
      {/* Левая панель: заголовок, форма создания, фильтры, список задач. */}
      <div className="main-panel glass-panel">
        <div className="panel-header">
          <h1>Чеклист</h1>
          <button onClick={toggleTheme} className="theme-toggle" title="Сменить тему">
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>

        {/* Форма создания новой задачи. */}
        <form onSubmit={addTask} className="task-form-container">
          <div className="task-form-main">
            <input type="text" value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder="Новая задача..." className="text-input" />
            <input type="datetime-local" value={deadlineValue} onChange={(e) => setDeadlineValue(e.target.value)} className="date-input" min={getMinDateTime()} />
            <button type="submit" className="add-btn">Добавить</button>
          </div>

          <div className="new-subtasks-container">
            {newSubtasks.map((subText, index) => (
              <div key={index} className="new-subtask-row">
                <input 
                  type="text" 
                  value={subText} 
                  onChange={(e) => updateNewSubtask(index, e.target.value)}
                  placeholder={`Подзадача ${index + 1}`}
                  className="subtask-input-form"
                />
                <button type="button" onClick={() => removeNewSubtaskField(index)} className="btn-icon small">✖</button>
              </div>
            ))}
            <button type="button" onClick={addNewSubtaskField} className="add-subtask-btn">
              + Добавить подзадачу
            </button>
          </div>
        </form>
        
        {/* Кнопки фильтрации задач. */}
        <div className="filters">
          <button onClick={() => setFilter('all')} className={filter === 'all' ? 'active' : ''}>Все</button>
          <button onClick={() => setFilter('active')} className={filter === 'active' ? 'active' : ''}>Активные</button>
          <button onClick={() => setFilter('completed')} className={filter === 'completed' ? 'active' : ''}>Выполненные</button>
        </div>
        
        {/* Контейнер со скроллом для списка задач. */}
        <div className="task-list-container">
          <DndContext 
            sensors={sensors} 
            collisionDetection={closestCenter} 
            onDragEnd={handleDragEnd}
            onDragStart={(e) => setActiveId(e.active.id)}
            onDragCancel={() => setActiveId(null)}
            modifiers={[restrictToVerticalAxis]} 
          >
            <SortableContext items={filteredTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
              <ul className="task-list">
                {/* Переборка отфильтрованных задач и рендеринг каждой карточки. */}
                {filteredTasks.map(task => {
                  const isExpanded = expandedTasks[task.id];
                  const hasSubtasks = task.subtasks && task.subtasks.length > 0;
                  const completedSubtasksCount = task.subtasks ? task.subtasks.filter(s => s.completed).length : 0;

                  return (
                    <SortableTask key={task.id} task={task} isEditing={editingId === task.id}>
                      <div className={`task-card ${task.completed ? 'completed' : ''}`}>
                        {/* Если задача редактируется, вывод инпута. Иначе — обычный вид карточки. */}
                        {editingId === task.id ? (
                          <>
                            <input type="text" value={editText} onChange={(e) => setEditText(e.target.value)} className="edit-input" onPointerDown={(e) => e.stopPropagation()} />
                            <div className="edit-actions">
                              <button onClick={() => saveEdit(task.id)} className="btn-small success">Сохранить</button>
                              <button onClick={() => setEditingId(null)} className="btn-small">Отмена</button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="task-header">
                              <button className={`expand-btn ${isExpanded ? 'expanded' : ''}`} onClick={() => toggleExpand(task.id)} disabled={!hasSubtasks && !isExpanded}>▶</button>
                              <label className="checkbox-container">
                                <input type="checkbox" checked={task.completed} onChange={() => toggleComplete(task.id)} />
                                <span className="checkmark"></span>
                              </label>
                              <div className="task-text-wrapper">
                                <span className="task-text">{task.text}</span>
                                {hasSubtasks && <span className="subtask-counter">({completedSubtasksCount}/{task.subtasks.length})</span>}
                              </div>
                              <div className="task-actions">
                                <button onClick={() => startEdit(task)} className="btn-icon">✎</button>
                                <button onClick={() => deleteTask(task.id)} className="btn-icon">🗑</button>
                              </div>
                            </div>
                            {task.deadline && (
                              <div className={`task-footer ${getDeadlineClass(task.deadline, task.completed)}`}>
                                <span className="deadline-icon">⏰︎</span>
                                <span>{formatDeadline(task.deadline)}</span>
                              </div>
                            )}
                            {/* Блок подзадач. */}
                            {isExpanded && (
                              <div className="subtasks-section">
                                {task.subtasks && task.subtasks.map(sub => (
                                  <div key={sub.id} className={`subtask-item ${sub.completed ? 'completed' : ''}`}>
                                    <label className="checkbox-container small">
                                      <input type="checkbox" checked={sub.completed} onChange={() => toggleSubtask(task.id, sub.id)} />
                                      <span className="checkmark"></span>
                                    </label>
                                    <span className="subtask-text">{sub.text}</span>
                                    <button onClick={() => deleteSubtask(task.id, sub.id)} className="btn-icon small">✖</button>
                                  </div>
                                ))}
                                <form onSubmit={(e) => addSubtask(task.id, e)} className="subtask-form">
                                  <input type="text" placeholder="+ Добавить подзадачу..." value={subtaskInputs[task.id] || ''} onChange={(e) => setSubtaskInputs(prev => ({ ...prev, [task.id]: e.target.value }))} className="subtask-input" />
                                </form>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </SortableTask>
                  );
                })}
              </ul>
            </SortableContext>
            <DragOverlay modifiers={[restrictToVerticalAxis, restrictToParentElement]}>
              {activeId ? (() => {
                const activeTask = tasks.find(t => t.id === activeId);
                if (!activeTask) return null;
                return (
                  <div className="task-card dragging-overlay">
                    <div className="task-header">
                      {/* Стрелочка (только для вида) */}
                      <button className="expand-btn" disabled>▶</button>
                      
                      <label className="checkbox-container">
                        <input type="checkbox" checked={activeTask.completed} readOnly />
                        <span className="checkmark"></span>
                      </label>
                      
                      <div className="task-text-wrapper">
                        <span className="task-text">{activeTask.text}</span>
                        {activeTask.subtasks && activeTask.subtasks.length > 0 && (
                          <span className="subtask-counter">
                            ({activeTask.subtasks.filter(s => s.completed).length}/{activeTask.subtasks.length})
                          </span>
                        )}
                      </div>

                      {/* Кнопки-плейсхолдеры */}
                      <div className="task-actions">
                        <button className="btn-icon" disabled>✎</button>
                        <button className="btn-icon" disabled>🗑</button>
                      </div>
                    </div>
                    
                    {activeTask.deadline && (
                      <div className={`task-footer ${getDeadlineClass(activeTask.deadline, activeTask.completed)}`}>
                        <span className="deadline-icon">⏰︎</span>
                        <span>{formatDeadline(activeTask.deadline)}</span>
                      </div>
                    )}
                  </div>
                );
              })() : null}
            </DragOverlay>
          </DndContext>
          {filteredTasks.length === 0 && <p className="empty-state">Задач нет.</p>}
        </div>
        
        {/* Футер (лев. п.): счетчик оставшихся задач и кнопка очистки.*/}
        <div className="footer-stats">
          <span>Осталось: {activeCount}</span>
          <button onClick={clearCompleted} className="clear-btn">Очистить выполненные</button>
        </div>
      </div>
      
      {/* Футер (прав. п.): виджеты статистики и ближайших дедлайнов.*/}
      <div className="side-panel glass-panel">
        <h2>Статистика</h2>
        <div className="widget">
          <p>Всего задач: <span>{tasks.length}</span></p>
          <p>Выполнено: <span>{completedTasks}</span></p>
          <p>Просрочено: <span>{tasks.filter(t => t.deadline && !t.completed && new Date(t.deadline) < new Date()).length}</span></p>
          
          {/* Прогресс-бар */}
          <div className="progress-container">
            <div className="progress-bar" style={{ width: `${progressPercent}%` }}></div>
          </div>
          <p className="progress-text">Выполнено на {progressPercent}%</p>
        </div>
        
        <h2>Ближайшие дедлайны</h2>
        <div className="widget deadline-widget">
           {upcomingDeadlines.length > 0 ? (
             upcomingDeadlines.map(task => (
               <div key={task.id} className="upcoming-item">
                 <span className="upcoming-title">{task.text}</span>
                 <span className="upcoming-date">⏰︎ {formatDeadline(task.deadline)}</span>
               </div>
             ))
           ) : (
             <p style={{ color: 'var(--text-muted)', fontSize: '14px', textAlign: 'center', margin: '10px 0' }}>
               Нет ближайших дедлайнов
             </p>
           )}
        </div>
      </div>
    </div>
  );
}

export default App;