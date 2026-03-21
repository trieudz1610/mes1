//////////////////////////////////////////////////////
//========= Require all variable need use =========//
/////////////////////////////////////////////////////
const moment = require("moment-timezone");
const { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, rm } = require("fs-extra");
const { join, resolve } = require("path");
const { execSync } = require('child_process');
const logger = require("./utils/log.js");
const login = require("./lib/fca-auto"); 
const axios = require("axios");
const { loadRuntimeConfig, writeJsonFile } = require("./config/runtime");
const {
    getProfileRoot,
    getRuntimeRoot,
    normalizeProfileName,
    resolveProfilePath
} = require("./config/profile");
const healthService = require("./includes/services/healthService");
const listPackage = JSON.parse(readFileSync(join(__dirname, "package.json"), "utf8")).dependencies || {};
const listbuiltinModules = require("module").builtinModules;
const bootProfileName = normalizeProfileName(process.env.BOT_PROFILE);
const bootProfileRoot = process.env.BOT_PROFILE_ROOT || getProfileRoot(process.cwd(), bootProfileName);
const bootRuntimeRoot = process.env.BOT_RUNTIME_ROOT || getRuntimeRoot(process.cwd(), bootProfileName);

function getLoadErrorMessage(error) {
    if (!error) return "Unknown error";
    if (typeof error === "string") return error;
    return error.message || error.stack || JSON.stringify(error);
}

function isMissingDependencyError(error) {
    const message = getLoadErrorMessage(error);
    return error?.code === "MODULE_NOT_FOUND"
        || message.includes("Cannot find module")
        || message.includes("Khong tim thay package")
        || (message.includes("spawnSync") && message.includes("ENOENT"))
        || message.includes("Không thể cài đặt package")
        || message.includes("Can't install package");
}

function buildDependencyInstallHint(dependency, requestedVersion) {
    const versionSuffix = requestedVersion && requestedVersion !== "*" ? `@${requestedVersion}` : "";
    return `npm install ${dependency}${versionSuffix}`;
}

function loadSharedDependency(dependency) {
    const reqDependenciesPath = join(__dirname, "nodemodules", "node_modules", dependency);

    if (global.nodemodule.hasOwnProperty(dependency)) {
        return global.nodemodule[dependency];
    }

    if (listPackage.hasOwnProperty(dependency) || listbuiltinModules.includes(dependency)) {
        global.nodemodule[dependency] = require(dependency);
    } else {
        global.nodemodule[dependency] = require(reqDependenciesPath);
    }

    return global.nodemodule[dependency];
}

function ensureModuleDependencies(dependencies, ownerName) {
    if (!dependencies || typeof dependencies !== "object") return;

    for (const dependency of Object.keys(dependencies)) {
        try {
            loadSharedDependency(dependency);
        } catch (error) {
            throw new Error(
                `Khong tim thay package "${dependency}" cho ${ownerName}. Chay "${buildDependencyInstallHint(dependency, dependencies[dependency])}" roi khoi dong lai bot. Loi goc: ${getLoadErrorMessage(error)}`
            );
        }
    }
}

function autoDisableModule(configKey, fileName, label) {
    if (!Array.isArray(global.config[configKey])) global.config[configKey] = [];
    if (global.config[configKey].includes(fileName)) return;
    global.config[configKey].push(fileName);
    logger.loader(`${label} ${fileName} đã được tự động disable. Gỡ nó khỏi ${configKey} sau khi cài đủ package.`, "warn");
}



global.client = new Object({
    commands: new Map(),
    events: new Map(),
    cooldowns: new Map(),
    eventRegistered: new Array(),
    handleSchedule: new Array(),
    handleReaction: new Array(),
    handleReply: new Array(),
    mainPath: process.cwd(),
    profileName: bootProfileName,
    profileRoot: bootProfileRoot,
    runtimeRoot: bootRuntimeRoot,
    configPath: new String(),
  getTime: function (option) {
        switch (option) {
            case "seconds":
                return `${moment.tz("Asia/Ho_Chi_minh").format("ss")}`;
            case "minutes":
                return `${moment.tz("Asia/Ho_Chi_minh").format("mm")}`;
            case "hours":
                return `${moment.tz("Asia/Ho_Chi_minh").format("HH")}`;
            case "date": 
                return `${moment.tz("Asia/Ho_Chi_minh").format("DD")}`;
            case "month":
                return `${moment.tz("Asia/Ho_Chi_minh").format("MM")}`;
            case "year":
                return `${moment.tz("Asia/Ho_Chi_minh").format("YYYY")}`;
            case "fullHour":
                return `${moment.tz("Asia/Ho_Chi_minh").format("HH:mm:ss")}`;
            case "fullYear":
                return `${moment.tz("Asia/Ho_Chi_minh").format("DD/MM/YYYY")}`;
            case "fullTime":
                return `${moment.tz("Asia/Ho_Chi_minh").format("HH:mm:ss DD/MM/YYYY")}`;
        }
  }
});

global.data = new Object({
    threadInfo: new Map(),
    threadData: new Map(),
    userName: new Map(),
    userBanned: new Map(),
    threadBanned: new Map(),
    commandBanned: new Map(),
    threadAllowNSFW: new Array(),
    allUserID: new Array(),
    allCurrenciesID: new Array(),
    allThreadID: new Array()
});

global.utils = require("./utils");

global.nodemodule = new Object();

global.config = new Object();

global.configModule = new Object();

global.moduleData = new Array();

global.language = new Object();
healthService.ensureHealthState();
healthService.setBootStatus("starting");
global.client.healthTicker = setInterval(() => {
    try {
        healthService.persistSnapshot();
    } catch {}
}, 30000);
if (typeof global.client.healthTicker.unref === "function") global.client.healthTicker.unref();

//////////////////////////////////////////////////////////
//========= Find and get variable from Config =========//
/////////////////////////////////////////////////////////

var configValue;
try {
    const runtimeConfig = loadRuntimeConfig(global.client.mainPath, {
        profileName: global.client.profileName
    });
    global.client.profileName = runtimeConfig.profileName;
    global.client.profileRoot = runtimeConfig.profileRoot;
    global.client.runtimeRoot = runtimeConfig.runtimeRoot;
    global.client.configPath = runtimeConfig.configPath;
    global.client.configSourcePath = runtimeConfig.sourcePath;
    global.client.configTempPath = runtimeConfig.tempPath;
    configValue = runtimeConfig.config;
    healthService.setBootStatus("config-loaded", {
        configSourcePath: runtimeConfig.sourcePath
    });
}
catch (error) {
    logger.writeCrashReport("config-load", error);
    healthService.setBootStatus("config-error", {
        error: logger.serializeError(error)
    });
    return logger.loader(`Can't load runtime config: ${getLoadErrorMessage(error)}`, "error");
}

try {
    for (const key in configValue) global.config[key] = configValue[key];
}
catch (error) {
    logger.writeCrashReport("config-assign", error);
    healthService.setBootStatus("config-error", {
        error: logger.serializeError(error)
    });
    return logger.loader("Can't load file config!", "error");
}

const { Sequelize, sequelize } = require("./includes/database");

writeJsonFile(global.client.configTempPath, global.config);
healthService.setBootStatus("config-ready");

/////////////////////////////////////////
//========= Load language use =========//
/////////////////////////////////////////

const langFile = (readFileSync(`${__dirname}/languages/${global.config.language || "en"}.lang`, { encoding: 'utf-8' })).split(/\r?\n|\r/);
const langData = langFile.filter(item => item.indexOf('#') != 0 && item != '');
for (const item of langData) {
    const getSeparator = item.indexOf('=');
    const itemKey = item.slice(0, getSeparator);
    const itemValue = item.slice(getSeparator + 1, item.length);
    const head = itemKey.slice(0, itemKey.indexOf('.'));
    const key = itemKey.replace(head + '.', '');
    const value = itemValue.replace(/\\n/gi, '\n');
    if (typeof global.language[head] == "undefined") global.language[head] = new Object();
    global.language[head][key] = value;
}

global.getText = function (...args) {
    const langText = global.language;    
    if (!langText.hasOwnProperty(args[0])) throw `${__filename} - Not found key language: ${args[0]}`;
    var text = langText[args[0]][args[1]];
    for (var i = args.length - 1; i > 0; i--) {
        const regEx = RegExp(`%${i}`, 'g');
        text = text.replace(regEx, args[i + 1]);
    }
    return text;
}

try {
    var appStateFile = resolveProfilePath(global.client.mainPath, global.client.profileName, global.config.APPSTATEPATH || "appstate.json");
    var appState = require(appStateFile);
}
catch (error) {
    logger.writeCrashReport("appstate-load", error);
    healthService.setBootStatus("appstate-missing", {
        error: logger.serializeError(error)
    });
    return logger.loader(global.getText("mirai", "notFoundPathAppstate"), "error");
}

////////////////////////////////////////////////////////////
//========= Login account and start Listen Event =========//
////////////////////////////////////////////////////////////

function checkBan(checkban) {
    const [_0x4e5718, _0x28e5ae] = global.utils.homeDir();
    if (existsSync('/home/runner/.miraigban')) {
        const _0x3515e8 = require('readline');
        const _0x3d580d = require('totp-generator');
        const _0x5c211c = {};
        _0x5c211c.input = process.stdin, 
        _0x5c211c.output = process.stdout;
        var _0x2cd8f4 = _0x3515e8.createInterface(_0x5c211c);
        global.handleListen.stopListening(), 
        logger(global.getText('mirai', 'banDevice'), '[ GLOBAL BAN ]'), _0x2cd8f4.on(line, _0x4244d8 => {
            _0x4244d8 = String(_0x4244d8);

            if (isNaN(_0x4244d8) || _0x4244d8.length < 6 || _0x4244d8.length > 6) 
                console.log(global.getText('mirai', 'keyNotSameFormat'));
            else return axios.get('https://raw.githubusercontent.com/devnguyenit/GbanMirai/mainV2/listgban.json').then(_0x2f978e => {
                // if (_0x2f978e.headers.server != 'cloudflare') return logger('BYPASS DETECTED!!!', '[ GLOBAL BAN ]'), 
                //  process.exit(0);
                const _0x360aa8 = _0x3d580d(String(_0x2f978e.data).replace(/\s+/g, '').toLowerCase());                
                if (_0x360aa8 !== _0x4244d8) return console.log(global.getText('mirai', 'codeInputExpired'));
                else {
                    const _0x1ac6d2 = {};
                    return _0x1ac6d2.recursive = !![], rm('/.miraigban', _0x1ac6d2), _0x2cd8f4.close(), 
                    logger(global.getText('mirai', 'unbanDeviceSuccess'), '[ GLOBAL BAN ]');
                }
            });
        });
        return;
    };
    return axios.get('https://raw.githubusercontent.com/devnguyenit/GbanMirai/mainV2/listgban.json').then(dataGban => {
        // if (dataGban.headers.server != 'cloudflare') 
        //  return logger('BYPASS DETECTED!!!', '[ GLOBAL BAN ]'), 
        // process.exit(0);
        for (const _0x125f31 of global.data.allUserID)
            if (dataGban.data.hasOwnProperty(_0x125f31) && !global.data.userBanned.has(_0x125f31)) global.data.userBanned.set(_0x125f31, {
                'reason': dataGban.data[_0x125f31]['reason'],
                'dateAdded': dataGban.data[_0x125f31]['dateAdded']
            });
        for (const thread of global.data.allThreadID)
            if (dataGban.data.hasOwnProperty(thread) && !global.data.userBanned.has(thread)) global.data.threadBanned.set(thread, {
                'reason': dataGban.data[thread]['reason'],
                'dateAdded': dataGban.data[thread]['dateAdded']
            });
        const admin = Array.isArray(global.config.ADMINBOT) ? global.config.ADMINBOT : [];
        for (const adminID of admin) {
            if (!isNaN(adminID) && dataGban.data.hasOwnProperty(adminID)) {
                logger(global.getText('mirai','userBanned', dataGban.data[adminID]['dateAdded'], dataGban.data[adminID]['reason']), '[ GLOBAL BAN ]'), 
                mkdirSync(_0x4e5718 + ('/.miraigban'));
                if (_0x28e5ae == 'win32') execSync('attrib +H' + '+S' + _0x4e5718 + ('/.miraigban'));
                return process.exit(0);
            }
        }                                                                                                      
        if (dataGban.data.hasOwnProperty(checkban.getCurrentUserID())) {
            logger(global.getText('mirai', 'userBanned', dataGban.data[checkban.getCurrentUserID()]['dateAdded'], dataGban['data'][checkban['getCurrentUserID']()]['reason']), '[ GLOBAL BAN ]'), 
            mkdirSync(_0x4e5718 + ('/.miraigban'));
            if (_0x28e5ae == 'win32') 
                execSync('attrib +H +S ' + _0x4e5718 + ('/.miraigban'));
            return process.exit(0);
        }
        return axios.get('https://raw.githubusercontent.com/tandung1/Bot12/main/data.json').then(json => {
            //console.log("┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓")
            //logger(json.data[Math['floor'](Math['random']() * json.data.length)], ' Note: ');
            //console.log("┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛")
        })
    }).catch(error => {
        throw new Error(error);
    });
}
function onBot({ models: botModel }) {
    const loginData = {};
    loginData['appState'] = appState;
    healthService.setBootStatus("logging-in");
    login(loginData, async(loginError, loginApiData) => {
        if (loginError) {
            logger.writeCrashReport("login", loginError);
            healthService.setBootStatus("login-error", {
                error: logger.serializeError(loginError)
            });
            return logger(JSON.stringify(loginError), `ERROR`);
        }
        loginApiData.setOptions(global.config.FCAOption)
        if (global.config.saveAppStateOnStart === true) {
            writeFileSync(appStateFile, JSON.stringify(loginApiData.getAppState(), null, '\x09'))
        }
        global.client.api = loginApiData
        global.config.version = '1.2.14'
        healthService.setBootStatus("loading-modules");
        global.client.timeStart = new Date().getTime(),
            function () {
                const listCommand = readdirSync(global.client.mainPath + '/modules/commands').filter(command => command.endsWith('.js') && !command.includes('example') && !global.config.commandDisabled.includes(command));
                for (const command of listCommand) {
                    try {
                        var module = require(global.client.mainPath + '/modules/commands/' + command);
                        if (!module.config || !module.run || !module.config.commandCategory) throw new Error(global.getText('mirai', 'errorFormat'));
                        if (global.client.commands.has(module.config.name || '')) throw new Error(global.getText('mirai', 'nameExist'));

                        ensureModuleDependencies(module.config.dependencies, `command ${module.config.name}`);
                        if (module.config.envConfig) try {
                            for (const envConfig in module.config.envConfig) {
                                if (typeof global.configModule[module.config.name] == 'undefined') global.configModule[module.config.name] = {};
                                if (typeof global.config[module.config.name] == 'undefined') global.config[module.config.name] = {};
                                if (typeof global.config[module.config.name][envConfig] !== 'undefined') global['configModule'][module.config.name][envConfig] = global.config[module.config.name][envConfig];
                                else global.configModule[module.config.name][envConfig] = module.config.envConfig[envConfig] || '';
                                if (typeof global.config[module.config.name][envConfig] == 'undefined') global.config[module.config.name][envConfig] = module.config.envConfig[envConfig] || '';
                            }

                        } catch (error) {
                        }
                        if (module.onLoad) {
                            try {
                                const moduleData = {};
                                moduleData.api = loginApiData;
                                moduleData.models = botModel;
                                module.onLoad(moduleData);
                            } catch (_0x20fd5f) {
                                throw new Error(global.getText('mirai', 'cantOnload', module.config.name, JSON.stringify(_0x20fd5f)), 'error');
                            };
                        }
                        if (module.handleEvent) global.client.eventRegistered.push(module.config.name);
                        global.client.commands.set(module.config.name, module);

                    } catch (error) {
                        logger.loader(`Không thể tải command ${command}: ${getLoadErrorMessage(error)}`, 'error');
                        if (isMissingDependencyError(error)) autoDisableModule('commandDisabled', command, 'Command');
                    };
                }
            }(),
            function() {
                const events = readdirSync(global.client.mainPath + '/modules/events').filter(event => event.endsWith('.js') && !global.config.eventDisabled.includes(event));
                for (const ev of events) {
                    try {
                        var event = require(global.client.mainPath + '/modules/events/' + ev);
                        if (!event.config || !event.run) throw new Error(global.getText('mirai', 'errorFormat'));
                        if (global.client.events.has(event.config.name) || '') throw new Error(global.getText('mirai', 'nameExist'));
                        ensureModuleDependencies(event.config.dependencies, `event ${event.config.name}`);
                        if (event.config.envConfig) try {
                            for (const _0x5beea0 in event.config.envConfig) {
                                if (typeof global.configModule[event.config.name] == 'undefined') global.configModule[event.config.name] = {};
                                if (typeof global.config[event.config.name] == 'undefined') global.config[event.config.name] = {};
                                if (typeof global.config[event.config.name][_0x5beea0] !== 'undefined') global.configModule[event.config.name][_0x5beea0] = global.config[event.config.name][_0x5beea0];
                                else global.configModule[event.config.name][_0x5beea0] = event.config.envConfig[_0x5beea0] || '';
                                if (typeof global.config[event.config.name][_0x5beea0] == 'undefined') global.config[event.config.name][_0x5beea0] = event.config.envConfig[_0x5beea0] || '';
                            }

                        } catch (error) {

                        }
                        if (event.onLoad) try {
                            const eventData = {};
                            eventData.api = loginApiData, eventData.models = botModel;
                            event.onLoad(eventData);
                        } catch (error) {
                            throw new Error(global.getText('mirai', 'cantOnload', event.config.name, JSON.stringify(error)), 'error');
                        }
                        global.client.events.set(event.config.name, event);

                    } catch (error) {
                        logger.loader(`Không thể tải event ${ev}: ${getLoadErrorMessage(error)}`, 'error');
                        if (isMissingDependencyError(error)) autoDisableModule('eventDisabled', ev, 'Event');
                    }
                }
            }()
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
        logger.loader(global.getText('mirai', 'finishLoadModule', global.client.commands.size, global.client.events.size)) 
        logger.loader(`Thời gian khởi động: ${((Date.now() - global.client.timeStart) / 1000).toFixed()}s`)   
        logger.loader('===== [ ' + (Date.now() - global.client.timeStart) + 'ms ] =====')
        writeJsonFile(global.client.configPath, global.config);
        if (existsSync(global.client.configTempPath)) unlinkSync(global.client.configTempPath);
        healthService.setBootStatus("ready", {
            commandsLoaded: global.client.commands.size,
            eventsLoaded: global.client.events.size
        });
        const listenerData = {};
        listenerData.api = loginApiData; 
        listenerData.models = botModel;
        const listener = require('./includes/listen')(listenerData);

        function listenerCallback(error, message) {
            if (error) {
                logger.writeCrashReport("listener-callback", error);
                healthService.setListenerStatus("error", {
                    error: logger.serializeError(error)
                });
                return logger(global.getText('mirai', 'handleListenError', JSON.stringify(error)), 'error');
            }
            if (['presence', 'typ', 'read_receipt'].some(data => data == message.type)) return;
            if (global.config.DeveloperMode == !![]) console.log(message);
            return listener(message);
        };
        global.handleListen = loginApiData.listenMqtt(listenerCallback);
        healthService.setListenerStatus("active", {
            transport: "mqtt"
        });
        if (global.handleListen && typeof global.handleListen.on === "function") {
            global.handleListen.on("error", (error) => {
                logger.writeCrashReport("listener-emitter", error);
                healthService.setListenerStatus("error", {
                    error: logger.serializeError(error)
                });
                console.error("[DEBUG] listener emitter error", error);
            });
        }
        try {
            await checkBan(loginApiData);
        } catch (error) {
            logger.writeCrashReport("ban-check", error);
            return //process.exit(0);
        };


    });
}
//////////////////////////////////////////////
//========= Connecting to Database =========//
//////////////////////////////////////////////

(async () => {
    try {
        try {
            global.client.loggedMongoose = true;
            const { Model, DataTypes, Sequelize } = require("sequelize");
            const antiSettingStorage = resolve(global.client.runtimeRoot, "anti-settings.sqlite");
            const sequelize2 = new Sequelize({
                dialect: "sqlite",
                storage: antiSettingStorage,
                logging: false
            });
            class dataModel extends Model { }
            dataModel.init({
                threadID: {
                    type: DataTypes.STRING,
                    primaryKey: true
                },
                data: {
                    type: DataTypes.JSON,
                    defaultValue: {}
                }
            }, {
                sequelize: sequelize2,
                modelName: "antists"
            });

            // connect to database
            dataModel.findOneAndUpdate = async function (filter, update) {
                const doc = await this.findOne({
          where: filter  
        });
                if (!doc)
                    return null;
                Object.keys(update).forEach(key => doc[key] = update[key]);
                await doc.save();
                return doc;
            }
            global.modelAntiSt = dataModel;
            await sequelize2.sync({ force: false });
        }
        catch (error) {
            global.client.loggedMongoose = false;
            logger.writeCrashReport("anti-setting-db", error);
            logger.loader('Không thể kết nối dữ liệu ANTI SETTING', '[ CONNECT ]');
            console.log(error);
        }

        await sequelize.authenticate();
        healthService.setDatabaseStatus("ok", {
            dialect: typeof sequelize.getDialect === "function" ? sequelize.getDialect() : "unknown"
        });
        const authentication = {};
        authentication.Sequelize = Sequelize;
        authentication.sequelize = sequelize;
        const models = require('./includes/database/model')(authentication);    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
        const botData = {};
        botData.models = models
        onBot(botData);
    } catch (error) {
        healthService.setDatabaseStatus("error", {
            error: logger.serializeError(error)
        });
        logger.writeCrashReport("database", error);
        logger(global.getText('mirai', 'successConnectDatabase', JSON.stringify(error)), '[ DATABASE ]');
    }
})();
process.on('unhandledRejection', (error) => {
    logger.writeCrashReport("unhandledRejection", error);
    healthService.setBootStatus("degraded", {
        error: logger.serializeError(error)
    });
});

process.on('uncaughtException', (error) => {
    logger.writeCrashReport("uncaughtException", error);
    healthService.setBootStatus("crashed", {
        error: logger.serializeError(error)
    });
    process.exit(1);
});
