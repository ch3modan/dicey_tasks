document.addEventListener('DOMContentLoaded', () => {

    const SKILL_TREE_DATA = {
        'root_willpower': { name: 'Willpower +1', cost: 1, x: 10, y: 50, stat: 'Willpower' },
        'root_intellect': { name: 'Intellect +1', cost: 1, x: 30, y: 50, stat: 'Intellect' },
        'root_focus': { name: 'Focus +1', cost: 1, x: 50, y: 50, stat: 'Focus' },
        'root_adaptability': { name: 'Adaptability +1', cost: 1, x: 70, y: 50, stat: 'Adaptability' },
        'root_resilience': { name: 'Resilience +1', cost: 1, x: 90, y: 50, stat: 'Resilience' },
        'wp_2': { name: 'Iron Will', desc: '+1 to all Willpower checks', cost: 2, x: 10, y: 30, prereq: 'root_willpower', passive: true},
        'int_2': { name: 'Clarity', desc: 'First re-roll of a failed Intellect check per day', cost: 2, x: 30, y: 30, prereq: 'root_intellect', active: true},
        'foc_2': { name: 'Deep Work', desc: '5% less Energy drain from tasks > 1 hour', cost: 2, x: 50, y: 30, prereq: 'root_focus', passive: true},
        'ada_2': { name: 'Pivotal Moment', desc: 'Gain Advantage on one Adaptability check per day', cost: 2, x: 70, y: 30, prereq: 'root_adaptability', active: true},
        'res_2': { name: 'Bounce Back', desc: 'Regain 10% more Energy from resting', cost: 2, x: 90, y: 30, prereq: 'root_resilience', passive: true},
        'combo_deep_focus': { name: 'Flow State', desc: 'Gain Advantage on all Focus checks when Mental Energy > 90%', cost: 3, x: 40, y: 10, prereq: ['int_2', 'foc_2'], passive: true}
    };

    const app = {
        character: {},
        tasks: [],
        MAX_LEVEL: 10,
        APP_VERSION: '1.0',

        // --- INITIALIZATION ---
        init() {
            this.loadState();
            this.renderAll();
            this.addEventListeners();
            setInterval(() => this.regenerateEnergy(), 60000); // Regenerate 1 energy per minute
        },

        renderAll() {
            this.renderStats();
            this.renderTasks();
            this.renderCheckButtons();
            this.updateXPBar();
            this.populateDropdowns();
            this.renderMentalEnergy();
            this.renderActiveEffects();
            this.updateXPPreview();
            this.updateSkillButton();
            this.checkPrestige();
        },

        addEventListeners() {
            document.getElementById('add-task-btn').addEventListener('click', () => this.addTask());
            document.getElementById('tasks-container').addEventListener('click', (e) => {
                const targetButton = e.target.closest('.complete-task-btn, .abandon-task-btn');
                if (!targetButton) return;

                const taskId = targetButton.dataset.taskId;
                if (targetButton.classList.contains('complete-task-btn')) {
                    this.completeTask(taskId);
                } else if (targetButton.classList.contains('abandon-task-btn')) {
                    this.abandonTask(taskId);
                }
            });
            document.getElementById('dc-slider').addEventListener('input', e => {
                document.getElementById('dc-value').textContent = e.target.value;
                this.updateProbabilityDisplay();
            });
            document.getElementById('check-buttons-container').addEventListener('click', e => {
                if (e.target.tagName === 'BUTTON') this.performCheck(e.target.dataset.stat);
            });
            document.getElementById('new-task-form').addEventListener('input', () => this.updateXPPreview());
            document.getElementById('skill-tree-btn').addEventListener('click', () => this.openSkillTreeModal());
            document.getElementById('close-skill-modal').addEventListener('click', () => this.closeSkillTreeModal());
            document.getElementById('confirm-prestige-btn').addEventListener('click', () => this.performPrestige());
            document.getElementById('cancel-prestige-btn').addEventListener('click', () => document.getElementById('prestige-modal').classList.add('hidden'));
        },

        // --- CORE MECHANICS ---
        getModifier(stat) {
            let baseValue = this.character.stats[stat].value;
            // Apply legacy bonus
            baseValue += this.character.prestigeLevel;
            // Could add passive skill bonuses here in the future
            return Math.floor((baseValue - 10) / 2);
        },

        calculateTaskDC(taskParams) {
            return 5 + parseInt(taskParams.complexity) + parseInt(taskParams.duration) + parseInt(taskParams.aversion);
        },

        calculateXP(taskParams) {
            const { complexity, duration, aversion } = taskParams;
            const baseXP = 10 + (parseInt(complexity) * 1.5 + parseInt(duration) * 1.0 + parseInt(aversion) * 2.5);
            return Math.round(baseXP);
        },

        calculateEnergyCost(taskParams) {
             const { complexity, duration } = taskParams;
             let cost = 5 + parseInt(complexity) + (parseInt(duration) * 1.5);
             // Apply skill effects
             if (this.character.unlockedSkills.includes('foc_2') && parseInt(duration) >= 7) {
                cost *= 0.95; // 5% less drain from Deep Work skill
             }
             return Math.round(cost);
        },

        regenerateEnergy() {
            let regenRate = 1;
            if (this.character.unlockedSkills.includes('res_2')) {
                regenRate *= 1.1; // 10% faster from Bounce Back
            }
            this.character.mentalEnergy.current = Math.min(this.character.mentalEnergy.max, this.character.mentalEnergy.current + regenRate);
            this.renderMentalEnergy();
            this.renderActiveEffects();
            this.saveState();
        },

        // --- RENDERING ---
        renderStats() {
            const container = document.getElementById('stats-container');
            container.innerHTML = '';
            const stats = this.character.stats;
            for (const stat in stats) {
                const modifier = this.getModifier(stat);
                const sign = modifier >= 0 ? '+' : '';
                container.innerHTML += `
                    <div class="flex justify-between items-center bg-gray-700 p-2 rounded-lg">
                        <div class="flex items-center"><span class="text-2xl mr-3">${stats[stat].icon}</span><span class="font-medium">${stat}</span></div>
                        <div><span class="font-bold text-xl">${stats[stat].value}</span><span class="text-sm text-gray-400 ml-1">(${sign}${modifier})</span></div>
                    </div>`;
            }
        },

        renderCheckButtons() {
            const container = document.getElementById('check-buttons-container');
            container.innerHTML = '';
            for (const stat in this.character.stats) {
                container.innerHTML += `<button data-stat="${stat}" class="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-2 px-4 rounded-lg text-sm">${this.character.stats[stat].icon} ${stat}</button>`;
            }
        },

        renderTasks() {
            const container = document.getElementById('tasks-container');
            container.innerHTML = '';
            this.tasks.forEach(task => {
                const rewardXP = this.calculateXP(task.params);
                container.innerHTML += `
                    <div class="task-card rounded-xl p-4 shadow-lg">
                        <div class="flex justify-between items-start mb-2">
                            <div>
                                <h3 class="font-bold text-lg">${task.name}</h3>
                                <p class="text-sm text-gray-400">Stat: ${this.character.stats[task.stat].icon} ${task.stat}</p>
                                <p class="text-sm text-gray-400">Energy Cost: ${this.calculateEnergyCost(task.params)}</p>
                            </div>
                            <div class="text-right">
                                <p class="text-lg font-bold text-indigo-400">+${rewardXP} XP</p>
                            </div>
                        </div>
                        <div class="flex justify-end space-x-2 mt-2">
                            <button data-task-id="${task.id}" class="abandon-task-btn btn-danger text-white font-bold py-1 px-3 rounded-lg text-xs">Abandon</button>
                            <button data-task-id="${task.id}" class="complete-task-btn bg-green-600 hover:bg-green-500 text-white font-bold py-1 px-3 rounded-lg text-xs">Complete</button>
                        </div>
                    </div>`;
            });
        },

        renderMentalEnergy() {
            const energy = this.character.mentalEnergy;
            const percentage = (energy.current / energy.max) * 100;
            const bar = document.getElementById('energy-bar');
            bar.style.width = `${percentage}%`;
            bar.textContent = `${Math.round(energy.current)}/${energy.max}`;
        },

        renderActiveEffects() {
            const display = document.getElementById('active-effects-display');
            const lowEnergyThreshold = 30;

            let effects = [];

            if (this.character.mentalEnergy.current <= lowEnergyThreshold) {
                 effects.push('<span class="text-red-400">Disadvantage (Cognitive Fatigue)</span>');
            }
            if (this.character.unlockedSkills.includes('combo_deep_focus') && this.character.mentalEnergy.current / this.character.mentalEnergy.max >= 0.9) {
                effects.push('<span class="text-green-400">Advantage (Flow State)</span>');
            }

            display.innerHTML = effects.join(' | ');
        },

        updateXPBar() {
            const char = this.character;
            document.getElementById('char-level').textContent = char.level;
            document.getElementById('xp-current').textContent = char.xp;
            document.getElementById('xp-needed').textContent = char.xpForNextLevel;
            const percentage = (char.xp / char.xpForNextLevel) * 100;
            document.getElementById('xp-bar').style.width = `${Math.min(percentage, 100)}%`;
        },

        updateXPPreview() {
            const params = {
                complexity: document.getElementById('task-complexity').value,
                duration: document.getElementById('task-duration').value,
                aversion: document.getElementById('task-aversion').value
            };
            document.getElementById('xp-preview').textContent = `${this.calculateXP(params)} XP`;
        },

        updateSkillButton() {
            document.getElementById('skill-points').textContent = this.character.skillPoints;
        },

        // --- USER ACTIONS ---
        addTask() {
            const name = document.getElementById('new-task-name').value;
            if (!name) { this.showNotification('Task name is required.', 'error'); return; }

            const task = {
                id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                name,
                stat: document.getElementById('new-task-stat').value,
                params: {
                    complexity: document.getElementById('task-complexity').value,
                    duration: document.getElementById('task-duration').value,
                    aversion: document.getElementById('task-aversion').value,
                }
            };

            this.tasks.unshift(task);
            this.renderTasks();
            document.getElementById('new-task-name').value = '';
            this.saveState();
        },

        abandonTask(taskId) {
            const taskIndex = this.tasks.findIndex(t => t.id === taskId);
            if (taskIndex > -1) {
                 const task = this.tasks[taskIndex];
                 const rewardXP = this.calculateXP(task.params);
                 const penaltyXP = Math.round(rewardXP * 0.25); // 25% XP penalty for abandoning
                 this.character.xp = Math.max(0, this.character.xp - penaltyXP);

                 this.tasks.splice(taskIndex, 1);

                 this.showNotification(`Task abandoned. You lose ${penaltyXP} XP.`, 'error');
                 this.renderAll(); // Re-render everything to show XP change
                 this.saveState();
            }
        },

        completeTask(taskId) {
            const taskIndex = this.tasks.findIndex(t => t.id === taskId);
            if (taskIndex === -1) return;

            const task = this.tasks[taskIndex];
            const energyCost = this.calculateEnergyCost(task.params);

            if (this.character.mentalEnergy.current < energyCost) {
                this.showNotification("Not enough Mental Energy. Rest first.", 'error');
                return;
            }

            this.character.mentalEnergy.current -= energyCost;

            let rewardXP = this.calculateXP(task.params);
            let message = `Task Complete! +${rewardXP} XP.`;
            let messageType = 'success';

            // Probabilistic Reward
            if (Math.random() < 0.2) { // 20% chance of critical success
                const bonusXP = Math.round(rewardXP * 0.5);
                rewardXP += bonusXP;
                message = `CRITICAL SUCCESS! +${rewardXP} XP (+${bonusXP} bonus)!`;
                messageType = 'info';
            }

            this.addXP(rewardXP);
            this.tasks.splice(taskIndex, 1); // Remove task
            this.renderAll();
            this.showNotification(message, messageType);
            this.saveState();
        },

        addXP(amount) {
            this.character.xp += amount;
            while (this.character.xp >= this.character.xpForNextLevel && this.character.level < this.MAX_LEVEL) {
                this.levelUp();
            }
            this.updateXPBar();
        },

        levelUp() {
            this.character.level++;
            this.character.xp -= this.character.xpForNextLevel;
            this.character.xpForNextLevel = Math.floor(this.character.xpForNextLevel * 1.5);
            this.character.skillPoints++;
            this.updateSkillButton();
                    this.showNotification(`LEVEL UP! You are now level ${this.character.level}! You gained a skill point.`, 'info');
            this.checkPrestige();
        },

        performCheck(stat) {
            this.updateProbabilityDisplay(stat);
            const dice = document.getElementById('dice');
            const rollResultEl = document.getElementById('roll-result');
            const dc = parseInt(document.getElementById('dc-slider').value);
            const modifier = this.getModifier(stat);

            let roll1 = Math.ceil(Math.random() * 20);
            let roll2 = Math.ceil(Math.random() * 20);
            let finalRoll = roll1;
            let rollText = `Rolled a <span class="font-bold text-white">${roll1}</span>.`;

            // Check for disadvantage/advantage
            const hasDisadvantage = this.character.mentalEnergy.current <= 30;
            const hasAdvantage = this.character.unlockedSkills.includes('combo_deep_focus') && this.character.mentalEnergy.current / this.character.mentalEnergy.max >= 0.9;

            if (hasAdvantage && !hasDisadvantage) {
                finalRoll = Math.max(roll1, roll2);
                rollText = `Rolled ${roll1}, ${roll2} (Advantage!). Kept <span class="font-bold text-white">${finalRoll}</span>.`
            } else if (hasDisadvantage) {
                finalRoll = Math.min(roll1, roll2);
                rollText = `Rolled ${roll1}, ${roll2} (Disadvantage!). Kept <span class="font-bold text-white">${finalRoll}</span>.`
            }

            const total = finalRoll + modifier;
            const success = total >= dc;

            rollResultEl.innerHTML = `${rollText}<br>Total: <span class="font-bold text-white">${total}</span> (vs DC ${dc})
                <br><span class="font-bold ${success ? 'text-green-400' : 'text-red-400'}">${success ? 'Success!' : 'Failure!'}</span>`;

            // Animate dice
            dice.style.transform = `rotateX(${(Math.floor(Math.random()*8)+4)*90}deg) rotateY(${(Math.floor(Math.random()*8)+4)*90}deg)`;
        },

        // --- SKILL TREE & PRESTIGE ---
        openSkillTreeModal() {
            document.getElementById('skill-points-modal').textContent = this.character.skillPoints;
            this.renderSkillTree();
            document.getElementById('skill-tree-modal').classList.remove('hidden');
            document.getElementById('skill-tree-modal').classList.add('flex');
        },

        closeSkillTreeModal() {
            document.getElementById('skill-tree-modal').classList.add('hidden');
            document.getElementById('skill-tree-modal').classList.remove('flex');
        },

        renderSkillTree() {
            const container = document.getElementById('skill-tree-container');
            container.innerHTML = ''; // Clear previous render

            // Render lines first
            for (const id in SKILL_TREE_DATA) {
                const skill = SKILL_TREE_DATA[id];
                if (skill.prereq) {
                    const prereqs = Array.isArray(skill.prereq) ? skill.prereq : [skill.prereq];
                    prereqs.forEach(p_id => {
                        const prereqSkill = SKILL_TREE_DATA[p_id];
                        this.drawSkillLine(container, skill, prereqSkill);
                    });
                }
            }

            // Render skills
            for (const id in SKILL_TREE_DATA) {
                const skill = SKILL_TREE_DATA[id];
                const isUnlocked = this.character.unlockedSkills.includes(id);
                let isAvailable = this.character.skillPoints >= skill.cost && !isUnlocked;

                if (skill.prereq) {
                    const prereqs = Array.isArray(skill.prereq) ? skill.prereq : [skill.prereq];
                    if (!prereqs.every(p => this.character.unlockedSkills.includes(p))) {
                        isAvailable = false;
                    }
                }

                const skillEl = document.createElement('div');
                skillEl.id = `skill-${id}`;
                skillEl.className = 'skill absolute border-2 rounded-lg p-2 text-center z-10'; // z-10 to be above lines
                skillEl.style.left = `${skill.x}%`;
                skillEl.style.top = `${skill.y}%`;
                skillEl.style.transform = 'translate(-50%, -50%)';
                skillEl.innerHTML = `<div class="font-bold text-sm">${skill.name}</div><div class="text-xs">${skill.desc || `Cost: ${skill.cost} SP`}</div>`;

                if (isUnlocked) skillEl.classList.add('unlocked');
                else if (isAvailable) {
                    skillEl.classList.add('available');
                    skillEl.onclick = () => this.unlockSkill(id);
                } else skillEl.classList.add('locked');

                container.appendChild(skillEl);
            }
        },

        drawSkillLine(container, skill1, skill2) {
            const x1 = skill1.x, y1 = skill1.y;
            const x2 = skill2.x, y2 = skill2.y;

            const length = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
            const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
            const transform = `rotate(${angle}deg)`;

            const line = document.createElement('div');
            line.className = 'skill-line';
            line.style.width = `${length}%`;
            line.style.left = `${x1}%`;
            line.style.top = `${y1}%`;
            line.style.transformOrigin = '0 0';
            line.style.transform = transform;
            container.appendChild(line);
        },

        unlockSkill(id) {
            const skill = SKILL_TREE_DATA[id];
            if (this.character.skillPoints >= skill.cost && !this.character.unlockedSkills.includes(id)) {
                this.character.skillPoints -= skill.cost;
                this.character.unlockedSkills.push(id);
                if (skill.stat) { // It's a stat increase skill
                    this.character.stats[skill.stat].value++;
                }
                this.openSkillTreeModal(); // Re-render
                this.renderAll();
                this.saveState();
            }
        },

        checkPrestige() {
            if (this.character.level >= this.MAX_LEVEL) {
                document.getElementById('prestige-modal').classList.remove('hidden');
                document.getElementById('prestige-modal').classList.add('flex');
            }
        },

        performPrestige() {
            this.character.prestigeLevel++;
            this.character.level = 1;
            this.character.xp = 0;
            this.character.xpForNextLevel = 100;
            this.character.skillPoints = 0;
            this.character.unlockedSkills = [];
             // Reset stats to base 10
            for(const stat in this.character.stats) {
                this.character.stats[stat].value = 10;
            }
            document.getElementById('prestige-modal').classList.add('hidden');
            this.renderAll();
            this.saveState();
                    this.showNotification(`Prestige Level ${this.character.prestigeLevel} reached! Permanent +1 to all base stats.`, 'info');
        },

        // --- UTILITY & DATA ---
        updateProbabilityDisplay(stat) {
            const probDisplay = document.getElementById('probability-display');
            if (!stat) {
                probDisplay.textContent = 'Select a stat to see success chance.';
                return;
            }
            const dc = parseInt(document.getElementById('dc-slider').value);
            const modifier = this.getModifier(stat);
            const neededRoll = dc - modifier;

            let probability = 0;
            if (neededRoll <= 1) probability = 100;
            else if (neededRoll > 20) probability = 0;
            else probability = ((21 - neededRoll) / 20) * 100;

            probDisplay.textContent = `Success Chance: ${probability.toFixed(0)}%`;
        },

        populateDropdowns() {
            const statSelect = document.getElementById('new-task-stat');
            statSelect.innerHTML = '';
            for (const stat in this.character.stats) {
                statSelect.innerHTML += `<option value="${stat}">${this.character.stats[stat].icon} ${stat}</option>`;
            }
        },

        saveState() {
            const state = {
                version: this.APP_VERSION,
                character: this.character,
                tasks: this.tasks,
            };
            localStorage.setItem('gamifiedExecutiveState', JSON.stringify(state));
        },

        loadState() {
            const savedState = localStorage.getItem('gamifiedExecutiveState');
            if (savedState) {
                const loaded = JSON.parse(savedState);

                // Migration logic can be added here in the future
                if (!loaded.version || loaded.version !== this.APP_VERSION) {
                    console.warn(`Old save data detected (v${loaded.version}), migrating to v${this.APP_VERSION}.`);
                    // For now, we just load it, but in the future, you could add:
                    // if (loaded.version === '1.0') { /* migrate from 1.0 to 1.1 */ }
                }

                this.character = loaded.character;
                this.tasks = loaded.tasks || []; // Handle case where old saves might not have tasks array
            } else {
                // Fresh start
                this.character = {
                    level: 1, xp: 0, xpForNextLevel: 100, skillPoints: 1, prestigeLevel: 0,
                    mentalEnergy: { current: 100, max: 100 },
                    unlockedSkills: [],
                    stats: {
                        'Willpower': { value: 10, icon: '🧘' }, 'Intellect': { value: 10, icon: '🧠' },
                        'Focus': { value: 10, icon: '🎯' }, 'Adaptability': { value: 10, icon: '⚡' },
                        'Resilience': { value: 10, icon: '🛡️' }
                    }
                };
                this.tasks = [{ id: 'task-initial-0', name: 'Read the "Framework" section of this app', stat: 'Intellect', params: { complexity: '2', duration: '0', aversion: '0' } }];
            }
        },

        showNotification(message, type = 'info') {
            const container = document.getElementById('notification-container');
            const notification = document.createElement('div');
            notification.className = `notification ${type}`;
            notification.textContent = message;

            container.appendChild(notification);

            // Trigger the animation
            setTimeout(() => {
                notification.classList.add('show');
            }, 10);

            // Remove the notification after some time
            setTimeout(() => {
                notification.classList.remove('show');
                notification.addEventListener('transitionend', () => {
                    notification.remove();
                });
            }, 5000);
        }
    };

    app.init();
});
