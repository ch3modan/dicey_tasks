document.addEventListener('DOMContentLoaded', () => {

    const SKILL_TREE_DATA = {
        // Tier 0
        'root_willpower': { name: 'Willpower +1', cost: 1, tier: 0, stat: 'Willpower' },
        'root_intellect': { name: 'Intellect +1', cost: 1, tier: 0, stat: 'Intellect' },
        'root_focus': { name: 'Focus +1', cost: 1, tier: 0, stat: 'Focus' },
        'root_adaptability': { name: 'Adaptability +1', cost: 1, tier: 0, stat: 'Adaptability' },
        'root_resilience': { name: 'Resilience +1', cost: 1, tier: 0, stat: 'Resilience' },
        // Tier 1
        'wp_2': { name: 'Iron Will', desc: '+1 to all Willpower checks', cost: 2, tier: 1, prereq: 'root_willpower', passive: true},
        'int_2': { name: 'Clarity', desc: 'First re-roll of a failed Intellect check per day', cost: 2, tier: 1, prereq: 'root_intellect', active: true},
        'foc_2': { name: 'Deep Work', desc: '5% less Energy drain from tasks > 1 hour', cost: 2, tier: 1, prereq: 'root_focus', passive: true},
        'ada_2': { name: 'Pivotal Moment', desc: 'Gain Advantage on one Adaptability check per day', cost: 2, tier: 1, prereq: 'root_adaptability', active: true},
        'res_2': { name: 'Bounce Back', desc: 'Regain 10% more Energy from resting', cost: 2, tier: 1, prereq: 'root_resilience', passive: true},
        // Tier 2
        'combo_deep_focus': { name: 'Flow State', desc: 'Gain Advantage on all Focus checks when Mental Energy > 90%', cost: 3, tier: 2, prereq: ['int_2', 'foc_2'], passive: true}
    };

     const app = {
        character: {},

        init() {
            this.loadState();
            this.renderStats();
            this.renderTasks();
            this.renderCheckButtons();
            this.updateXPBar();
            this.updateEnergyBar();
            this.updateActiveEffects();

            document.getElementById('add-task-btn').addEventListener('click', () => this.addTask());
            document.getElementById('new-task-form').addEventListener('change', () => this.updateXPPreview());
            document.getElementById('dc-slider').addEventListener('input', () => this.updateProbabilityDisplay());
            document.getElementById('skill-tree-btn').addEventListener('click', () => this.openSkillTreeModal());
            document.getElementById('close-skill-modal').addEventListener('click', () => this.closeSkillTreeModal());
            document.getElementById('cancel-prestige-btn').addEventListener('click', () => this.closePrestigeModal());
            document.getElementById('confirm-prestige-btn').addEventListener('click', () => this.confirmPrestige());
            document.getElementById('tasks-container').addEventListener('click', (e) => this.handleTaskClick(e));

            this.updateXPPreview();
            this.updateProbabilityDisplay();

            // Populate stat dropdown
            const statSelect = document.getElementById('new-task-stat');
            Object.keys(this.character.stats).forEach(stat => {
                const option = document.createElement('option');
                option.value = stat;
                option.textContent = stat.charAt(0).toUpperCase() + stat.slice(1);
                statSelect.appendChild(option);
            });

            // Set up hourly energy regeneration
            setInterval(() => {
                let energyGain = 10;
                 if (this.character.unlockedSkills.includes('res_2')) { // Bounce Back skill
                    energyGain *= 1.10;
                }
                this.character.mentalEnergy.current = Math.min(this.character.mentalEnergy.max, this.character.mentalEnergy.current + energyGain);
                this.updateEnergyBar();
                this.saveState();
            }, 3600 * 1000); // every hour
        },

        loadState() {
            const savedState = localStorage.getItem('executiveGameState');
            if (savedState) {
                this.character = JSON.parse(savedState);
            } else {
                this.createCharacter();
            }
        },

        saveState() {
            localStorage.setItem('executiveGameState', JSON.stringify(this.character));
        },

        createCharacter() {
            this.character = {
                level: 1,
                xp: 0,
                tasks: [],
                skillPoints: 1,
                unlockedSkills: [],
                prestige: 0,
                stats: {
                    Willpower: { base: 10 },
                    Intellect: { base: 10 },
                    Focus: { base: 10 },
                    Adaptability: { base: 10 },
                    Resilience: { base: 10 },
                },
                mentalEnergy: {
                    current: 100,
                    max: 100
                },
            };
            this.saveState();
        },

        renderStats() {
            const container = document.getElementById('stats-container');
            container.innerHTML = '';
            for (const stat in this.character.stats) {
                const statValue = this.character.stats[stat].base;
                const modifier = this.getStatModifier(stat);
                const statEl = document.createElement('div');
                statEl.className = 'flex justify-between items-center';
                statEl.innerHTML = `
                    <span class="font-medium">${stat}</span>
                    <span class="font-bold text-lg">${statValue} <span class="text-sm text-gray-400">(${modifier >= 0 ? '+' : ''}${modifier})</span></span>
                `;
                container.appendChild(statEl);
            }
            document.getElementById('skill-points').textContent = this.character.skillPoints;
            document.getElementById('prestige-display').textContent = this.character.prestige > 0 ? `Legacy Bonus: +${this.character.prestige}` : '';
        },

        renderCheckButtons() {
             const container = document.getElementById('check-buttons-container');
             container.innerHTML = '';
             Object.keys(this.character.stats).forEach(stat => {
                const btn = document.createElement('button');
                btn.className = 'btn-secondary text-white font-bold py-2 px-3 rounded-lg text-sm';
                btn.textContent = stat;
                btn.dataset.stat = stat; // Use data attribute
                container.appendChild(btn);
             });
             container.addEventListener('click', (e) => {
                 if(e.target.dataset.stat) {
                    this.rollCognitiveCheck(e.target.dataset.stat);
                 }
             });
        },

        handleTaskClick(e) {
            const button = e.target.closest('button');
            if (!button) return;

            const action = button.dataset.action;
            const taskId = parseInt(button.dataset.taskId, 10);

            if (action === 'complete') {
                this.completeTask(taskId);
            } else if (action === 'abandon') {
                this.abandonTask(taskId);
            }
        },

        getStatModifier(statName) {
            let baseValue = this.character.stats[statName]?.base || 10;

            // Apply skill bonuses
            if(statName === 'Willpower' && this.character.unlockedSkills.includes('root_willpower')) baseValue += 1;
            if(statName === 'Intellect' && this.character.unlockedSkills.includes('root_intellect')) baseValue += 1;
            if(statName === 'Focus' && this.character.unlockedSkills.includes('root_focus')) baseValue += 1;
            if(statName === 'Adaptability' && this.character.unlockedSkills.includes('root_adaptability')) baseValue += 1;
            if(statName === 'Resilience' && this.character.unlockedSkills.includes('root_resilience')) baseValue += 1;

            // Apply prestige bonus
            baseValue += this.character.prestige;

            return Math.floor((baseValue - 10) / 2);
        },

        updateProbabilityDisplay() {
            const dc = parseInt(document.getElementById('dc-slider').value);
            document.getElementById('dc-value').textContent = dc;

            // For a quick display, we'll show the probability for the first stat as an example
            const exampleStat = Object.keys(this.character.stats)[0];
            const modifier = this.getStatModifier(exampleStat);
            const neededRoll = dc - modifier;
            const successChance = Math.max(0, Math.min(100, (21 - neededRoll) / 20 * 100));

            document.getElementById('probability-display').innerHTML = `~${successChance.toFixed(0)}% Success Chance (e.g. for ${exampleStat})`;
        },

        calculateXP(complexity, duration, aversion) {
            return 5 + parseInt(complexity) + parseInt(duration) + (parseInt(aversion) * 2);
        },

        calculateEnergyCost(complexity, duration, aversion) {
            return 5 + Math.floor(parseInt(complexity)/2) + Math.floor(parseInt(duration)/2) + parseInt(aversion);
        },

        updateXPPreview() {
            const complexity = document.getElementById('task-complexity').value;
            const duration = document.getElementById('task-duration').value;
            const aversion = document.getElementById('task-aversion').value;
            const xp = this.calculateXP(complexity, duration, aversion);
            document.getElementById('xp-preview').textContent = `${xp} XP`;
        },

        addTask() {
            const name = document.getElementById('new-task-name').value;
            if (!name) return;

            const complexity = document.getElementById('task-complexity').value;
            const duration = document.getElementById('task-duration').value;
            const aversion = document.getElementById('task-aversion').value;
            const stat = document.getElementById('new-task-stat').value;

            const task = {
                id: Date.now(),
                name: name,
                stat: stat,
                xp: this.calculateXP(complexity, duration, aversion),
                energyCost: this.calculateEnergyCost(complexity, duration, aversion),
                params: { complexity, duration, aversion }
            };

            this.character.tasks.push(task);
            this.renderTasks();
            this.saveState();
            document.getElementById('new-task-name').value = '';
        },

        renderTasks() {
            const container = document.getElementById('tasks-container');
            container.innerHTML = '';
            this.character.tasks.forEach(task => {
                const taskEl = document.createElement('div');
                taskEl.className = 'task-card p-4 rounded-lg shadow-md';

                // Use a function to escape HTML to prevent issues with quotes in names
                const escapeHTML = (str) => {
                    const p = document.createElement('p');
                    p.appendChild(document.createTextNode(str));
                    return p.innerHTML;
                };

                taskEl.innerHTML = `
                    <h3 class="font-bold text-lg">${escapeHTML(task.name)}</h3>
                    <p class="text-sm text-gray-400">Target: ${task.stat}</p>
                    <div class="flex justify-between items-center mt-3">
                        <span class="font-semibold text-green-400">+${task.xp} XP</span>
                        <span class="font-semibold text-blue-400">-${task.energyCost} Energy</span>
                    </div>
                    <div class="flex gap-2 mt-4">
                        <button class="flex-1 btn-primary text-white font-bold py-1 px-3 rounded-md" data-action="complete" data-task-id="${task.id}">Complete</button>
                        <button class="flex-1 btn-danger text-white font-bold py-1 px-3 rounded-md" data-action="abandon" data-task-id="${task.id}">Abandon</button>
                    </div>
                `;
                container.appendChild(taskEl);
            });
        },

        completeTask(taskId) {
            const taskIndex = this.character.tasks.findIndex(t => t.id === taskId);
            if (taskIndex === -1) return;

            const task = this.character.tasks[taskIndex];

            // Check for sufficient energy
            if (this.character.mentalEnergy.current < task.energyCost) {
                this.showToast("Not enough Mental Energy to complete this task! Rest first.");
                return;
            }
            this.character.mentalEnergy.current -= task.energyCost;

            let finalXp = task.xp;
            // Probabilistic Reward: 20% chance of "Critical Success" for 50% bonus XP
            if (Math.random() < 0.2) {
                finalXp = Math.ceil(finalXp * 1.5);
                // Future feature: add a visual "Critical!" indicator
            }

            this.addXP(finalXp);
            this.character.tasks.splice(taskIndex, 1);

            this.renderTasks();
            this.updateXPBar();
            this.updateEnergyBar();
            this.saveState();
        },

        showToast(message) {
            const toast = document.getElementById('toast-notification');
            toast.textContent = message;
            toast.classList.add('show');
            setTimeout(() => {
                toast.classList.remove('show');
            }, 3000);
        },

        abandonTask(taskId) {
            const taskIndex = this.character.tasks.findIndex(t => t.id === taskId);
            if (taskIndex === -1) return;

            const task = this.character.tasks[taskIndex];
            const penalty = Math.ceil(task.xp * 0.25); // 25% penalty
            this.character.xp = Math.max(0, this.character.xp - penalty);

            this.character.tasks.splice(taskIndex, 1);

            this.renderTasks();
            this.updateXPBar(); // Update bar to show lost XP
            this.saveState();
        },

        addXP(amount) {
            this.character.xp += amount;
            this.levelUp();
        },

        levelUp() {
            let xpNeeded = Math.floor(100 * Math.pow(1.5, this.character.level - 1));
            while (this.character.xp >= xpNeeded) {
                if (this.character.level >= 20) {
                    this.openPrestigeModal();
                    this.character.xp = xpNeeded; // Cap XP at max level
                    break;
                }
                this.character.xp -= xpNeeded;
                this.character.level++;
                this.character.skillPoints++;
                xpNeeded = Math.floor(100 * Math.pow(1.5, this.character.level - 1));
            }
            this.updateXPBar();
        },

        updateXPBar() {
            const xpNeeded = Math.floor(100 * Math.pow(1.5, this.character.level - 1));
            const percentage = Math.min(100, (this.character.xp / xpNeeded) * 100);
            document.getElementById('char-level').textContent = this.character.level;
            document.getElementById('xp-current').textContent = this.character.xp;
            document.getElementById('xp-needed').textContent = xpNeeded;
            document.getElementById('xp-bar').style.width = `${percentage}%`;
        },

        updateEnergyBar() {
            const energy = this.character.mentalEnergy;
            const percentage = (energy.current / energy.max) * 100;
            const bar = document.getElementById('energy-bar');
            bar.style.width = `${percentage}%`;
            bar.textContent = `${Math.round(energy.current)}/${energy.max}`;
            this.updateActiveEffects();
        },

        updateActiveEffects() {
            const display = document.getElementById('active-effects-display');
            if (this.character.mentalEnergy.current <= 30) {
                 display.innerHTML = `<span class="text-red-400 font-semibold">Disadvantage on all checks!</span>`;
            } else if (this.character.unlockedSkills.includes('combo_deep_focus') && this.character.mentalEnergy.current > 90) {
                display.innerHTML = `<span class="text-yellow-400 font-semibold">Flow State: Advantage on Focus checks!</span>`;
            } else {
                display.textContent = '';
            }
        },

        rollCognitiveCheck(stat) {
            const dice = document.getElementById('dice');
            const rollResultEl = document.getElementById('roll-result');
            const dc = parseInt(document.getElementById('dc-slider').value);
            const modifier = this.getStatModifier(stat);

            // Start animation
            dice.style.transform = `rotateX(1440deg) rotateY(1440deg) rotateZ(720deg)`;

            setTimeout(() => {
                let roll1 = Math.ceil(Math.random() * 20);
                let roll2 = Math.ceil(Math.random() * 20);
                let finalRoll = roll1;
                let rollText = `Rolled a <span class="font-bold text-white">${finalRoll}</span>.`;

                const hasDisadvantage = this.character.mentalEnergy.current <= 30;
                const hasAdvantage = this.character.unlockedSkills.includes('combo_deep_focus') && stat === 'Focus' && this.character.mentalEnergy.current > 90;

                if (hasDisadvantage && !hasAdvantage) {
                    finalRoll = Math.min(roll1, roll2);
                    rollText = `Rolled ${roll1}, ${roll2} (Disadvantage!). Kept <span class="font-bold text-white">${finalRoll}</span>.`
                } else if (hasAdvantage && !hasDisadvantage) {
                     finalRoll = Math.max(roll1, roll2);
                    rollText = `Rolled ${roll1}, ${roll2} (Advantage!). Kept <span class="font-bold text-white">${finalRoll}</span>.`
                }

                const total = finalRoll + modifier;

                let outcomeText = '';
                let outcomeColor = '';

                if (finalRoll === 20) {
                    outcomeText = 'Critical Success!';
                    outcomeColor = 'text-yellow-400';
                    this.grantRewardForCheck('critical');
                } else if (total >= dc) {
                    outcomeText = 'Success!';
                    outcomeColor = 'text-green-400';
                    this.grantRewardForCheck('success');
                } else if (total >= dc - 3) { // Near miss
                    outcomeText = 'Partial Success.';
                    outcomeColor = 'text-blue-400';
                    this.grantRewardForCheck('partial');
                } else {
                    outcomeText = 'Failure.';
                    outcomeColor = 'text-red-400';
                    this.grantRewardForCheck('failure');
                }

                rollResultEl.innerHTML = `${rollText}<br>Total: <span class="font-bold text-white">${total}</span> (vs DC ${dc})
                    <br><span class="font-bold ${outcomeColor}">${outcomeText}</span>`;

                // Generic spin animation that doesn't pretend to land on the result.
                const randomSpinX = 3 + Math.floor(Math.random() * 4);
                const randomSpinY = 3 + Math.floor(Math.random() * 4);
                dice.style.transform = `rotateX(${randomSpinX * 360}deg) rotateY(${randomSpinY * 360}deg)`;

                // Reset the dice face text after animation
                setTimeout(() => {
                    dice.querySelector('.front').textContent = '?';
                }, 1100);
            }, 1000);
        },

        grantRewardForCheck(successLevel) {
            let rewardXP = 0;
            switch (successLevel) {
                case 'critical': rewardXP = 5; break;
                case 'success': rewardXP = 3; break;
                case 'partial': rewardXP = 1; break;
                case 'failure': rewardXP = 0; break;
            }
            if (rewardXP > 0) {
                this.addXP(rewardXP);
                this.updateXPBar();
                this.saveState();
            }
        },

        openSkillTreeModal() {
            document.getElementById('skill-points-modal').textContent = this.character.skillPoints;
            this.renderSkillTree();
            window.addEventListener('resize', () => this.drawSkillTreeLines());
            document.getElementById('skill-tree-modal').classList.remove('hidden');
            document.getElementById('skill-tree-modal').classList.add('flex');
        },

        closeSkillTreeModal() {
            window.removeEventListener('resize', () => this.drawSkillTreeLines());
            document.getElementById('skill-tree-modal').classList.add('hidden');
            document.getElementById('skill-tree-modal').classList.remove('flex');
        },

        renderSkillTree() {
            const container = document.getElementById('skill-tree-container');
            container.innerHTML = '';

            const tiers = {};
            for (const id in SKILL_TREE_DATA) {
                const skill = SKILL_TREE_DATA[id];
                if (!tiers[skill.tier]) tiers[skill.tier] = [];
                tiers[skill.tier].push({ id, ...skill });
            }

            Object.keys(tiers).sort((a,b) => a - b).forEach(tierLevel => {
                const columnEl = document.createElement('div');
                columnEl.className = 'skill-tier-column';

                tiers[tierLevel].forEach(skillData => {
                    const { id, ...skill } = skillData;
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
                    skillEl.className = 'skill border-2 rounded-lg p-2 text-center';
                    skillEl.innerHTML = `<div class="font-bold text-sm">${skill.name}</div><div class="text-xs">${skill.desc || `Cost: ${skill.cost} SP`}</div>`;

                    if (isUnlocked) skillEl.classList.add('unlocked');
                    else if (isAvailable) {
                        skillEl.classList.add('available');
                        skillEl.onclick = () => this.unlockSkill(id);
                    } else skillEl.classList.add('locked');

                    skillEl.addEventListener('mouseover', () => this.highlightPrereqs(id));
                    skillEl.addEventListener('mouseout', () => this.clearHighlights());

                    columnEl.appendChild(skillEl);
                });
                container.appendChild(columnEl);
            });

            setTimeout(() => this.drawSkillTreeLines(), 0);
        },

        drawSkillTreeLines() {
            const container = document.getElementById('skill-tree-container');
            let svg = container.querySelector('svg.skill-connector-svg');
            if (svg) {
                svg.innerHTML = '';
            } else {
                svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.classList.add('skill-connector-svg');
                svg.style.position = 'absolute';
                svg.style.top = '0';
                svg.style.left = '0';
                svg.style.width = '100%';
                svg.style.height = '100%';
                svg.style.zIndex = '0';
                container.prepend(svg);
            }

            for (const id in SKILL_TREE_DATA) {
                const skill = SKILL_TREE_DATA[id];
                if (!skill.prereq) continue;

                const toEl = document.getElementById(`skill-${id}`);
                if (!toEl) continue;

                const prereqs = Array.isArray(skill.prereq) ? skill.prereq : [skill.prereq];
                prereqs.forEach(prereqId => {
                    const fromEl = document.getElementById(`skill-${prereqId}`);
                    if (!fromEl) return;

                    const containerRect = container.getBoundingClientRect();
                    const fromRect = fromEl.getBoundingClientRect();
                    const toRect = toEl.getBoundingClientRect();

                    const x1 = fromRect.left - containerRect.left + fromRect.width / 2;
                    const y1 = fromRect.top - containerRect.top + fromRect.height / 2;
                    const x2 = toRect.left - containerRect.left + toRect.width / 2;
                    const y2 = to-rect.top - containerRect.top + toRect.height / 2;

                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', x1);
                    line.setAttribute('y1', y1);
                    line.setAttribute('x2', x2);
                    line.setAttribute('y2', y2);
                    line.setAttribute('stroke', '#4b5563');
                    line.setAttribute('stroke-width', '2');
                    svg.appendChild(line);
                });
            }
        },

        highlightPrereqs(skillId) {
            this.clearHighlights();
            const skill = SKILL_TREE_DATA[skillId];
            if (skill && skill.prereq) {
                const prereqs = Array.isArray(skill.prereq) ? skill.prereq : [skill.prereq];
                prereqs.forEach(prereqId => {
                    const el = document.getElementById(`skill-${prereqId}`);
                    if (el) el.classList.add('highlight-prereq');
                });
            }
        },

        clearHighlights() {
            document.querySelectorAll('.skill.highlight-prereq').forEach(el => el.classList.remove('highlight-prereq'));
        },

        unlockSkill(id) {
            const skill = SKILL_TREE_DATA[id];
            if (this.character.skillPoints >= skill.cost && !this.character.unlockedSkills.includes(id)) {
                this.character.skillPoints -= skill.cost;
                this.character.unlockedSkills.push(id);
                this.applyPassiveSkills();
                this.renderSkillTree();
                this.renderStats();
                this.saveState();
                document.getElementById('skill-points-modal').textContent = this.character.skillPoints;
            }
        },

        applyPassiveSkills() {
            // This is where you would apply ongoing effects from skills.
            // For now, the stat bonuses are calculated on-the-fly in getStatModifier.
            // Other passives like energy cost reduction would be checked when relevant.
        },

        openPrestigeModal() {
            document.getElementById('prestige-modal').classList.remove('hidden');
            document.getElementById('prestige-modal').classList.add('flex');
        },

        closePrestigeModal() {
            document.getElementById('prestige-modal').classList.add('hidden');
            document.getElementById('prestige-modal').classList.remove('flex');
        },

        confirmPrestige() {
            this.character.level = 1;
            this.character.xp = 0;
            this.character.skillPoints = 1;
            this.character.unlockedSkills = [];
            this.character.prestige += 1;

            // Reset stats, could be a full reset or partial
            Object.keys(this.character.stats).forEach(stat => {
                this.character.stats[stat].base = 10;
            });

            this.saveState();
            this.renderStats();
            this.updateXPBar();
            this.closePrestigeModal();
        }
    };

    app.init();

});
