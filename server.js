require('dotenv').config();
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Sequelize, DataTypes, Op } = require('sequelize');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const sequelize = new Sequelize(
    process.env.DB_NAME || 'poliklinika',
    process.env.DB_USER || 'postgres',
    process.env.DB_PASSWORD || 'nodirbek@05',
    {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        dialect: 'postgres',
        logging: false,
        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000
        }
    }
);

async function initDb() {
    try {
        await sequelize.authenticate();
        console.log('✅ PostgreSQL ga ulanish muvaffaqiyatli');
        return true;
    } catch (error) {
        console.error('❌ Database ga ulanish xatosi:', error.message);
        console.log('ℹ️ Local demo rejimda ishga tushirilmoqda...');
        return false;
    }
}

const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    email: { type: DataTypes.STRING, unique: true, allowNull: false },
    passwordHash: { type: DataTypes.STRING, allowNull: true },
    name: { type: DataTypes.STRING },
    phone: { type: DataTypes.STRING },
    role: { type: DataTypes.STRING, defaultValue: 'staff' }
}, { tableName: 'users', timestamps: true });

const Patient = sequelize.define('Patient', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    firstName: { type: DataTypes.STRING, allowNull: false },
    lastName: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING },
    email: { type: DataTypes.STRING },
    birthDate: { type: DataTypes.DATE },
    gender: { type: DataTypes.STRING },
    address: { type: DataTypes.TEXT },
    diagnosis: { type: DataTypes.TEXT }
}, { tableName: 'patients', timestamps: true });

const Doctor = sequelize.define('Doctor', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    specialization: { type: DataTypes.STRING },
    phone: { type: DataTypes.STRING },
    email: { type: DataTypes.STRING },
    room: { type: DataTypes.STRING },
    schedule: { type: DataTypes.STRING },
    experience: { type: DataTypes.INTEGER }
}, { tableName: 'doctors', timestamps: true });

const Appointment = sequelize.define('Appointment', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    patientId: { type: DataTypes.INTEGER, allowNull: false },
    doctorId: { type: DataTypes.INTEGER, allowNull: false },
    date: { type: DataTypes.DATE, allowNull: false },
    reason: { type: DataTypes.TEXT },
    status: { type: DataTypes.STRING, defaultValue: 'scheduled' }
}, { tableName: 'appointments', timestamps: true });

Patient.hasMany(Appointment, { foreignKey: 'patientId' });
Appointment.belongsTo(Patient, { foreignKey: 'patientId' });

Doctor.hasMany(Appointment, { foreignKey: 'doctorId' });
Appointment.belongsTo(Doctor, { foreignKey: 'doctorId' });

function ensureAuth(req, res, next) {
    const token = req.cookies.token;
    if (!token) return res.redirect('/login');
    
    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET || 'poliklinika_secret_2024');
        return next();
    } catch (err) {
        res.clearCookie('token');
        return res.redirect('/login');
    }
}

function isAdmin(req, res, next) {
    if (req.user && req.user.role === 'admin') {
        return next();
    }
    res.status(403).send('Admin huquqi kerak');
}

async function createDemoData() {
    try {
        const userCount = await User.count();
        if (userCount === 0) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await User.create({
                email: 'admin@poliklinika.uz',
                passwordHash: hashedPassword,
                name: 'Admin User',
                phone: '+998901234567',
                role: 'admin'
            });
            console.log('✅ Demo admin yaratildi: admin@poliklinika.uz / admin123');
        }

        const patientCount = await Patient.count();
        if (patientCount === 0) {
            const patients = [
                {
                    firstName: 'Ali',
                    lastName: 'Valiyev',
                    phone: '+998901234567',
                    email: 'ali@example.com',
                    gender: 'male',
                    address: 'Toshkent shahar',
                    diagnosis: 'Gipertoniya'
                },
                {
                    firstName: 'Gulnora',
                    lastName: 'Rahimova',
                    phone: '+998901234568',
                    email: 'gulnora@example.com',
                    gender: 'female',
                    address: 'Toshkent shahar',
                    diagnosis: 'Diabetes'
                }
            ];
            await Patient.bulkCreate(patients);
            console.log('✅ Demo bemorlar yaratildi');
        }

        const doctorCount = await Doctor.count();
        if (doctorCount === 0) {
            const doctors = [
                {
                    name: 'Dr. Sanobar Alimova',
                    specialization: 'Terapevt',
                    phone: '+998901111111',
                    email: 'sanobar@poliklinika.uz',
                    room: '101',
                    schedule: '09:00-18:00',
                    experience: 10
                },
                {
                    name: 'Dr. Farrux Ismoilov',
                    specialization: 'Jarroh',
                    phone: '+998901111112',
                    email: 'farrux@poliklinika.uz',
                    room: '205',
                    schedule: '08:00-17:00',
                    experience: 15
                }
            ];
            await Doctor.bulkCreate(doctors);
            console.log('✅ Demo shifokorlar yaratildi');
        }

        console.log('✅ Barcha demo ma\'lumotlar yaratildi');
    } catch (error) {
        console.error('❌ Demo ma\'lumot yaratishda xatolik:', error.message);
    }
}


app.get('/', (req, res) => {
    res.redirect('/login');
});

app.get('/login', (req, res) => {
    if (req.cookies && req.cookies.token) {
        try {
            jwt.verify(req.cookies.token, process.env.JWT_SECRET || 'poliklinika_secret_2024');
            return res.redirect('/dashboard');
        } catch (e) {
            res.clearCookie('token');
        }
    }
    
    res.render('index', {
        page: 'login',
        pageTitle: 'Poliklinika Tizimiga Kirish',
        user: null,
        data: {},
        flash: null
    });
});

app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.render('index', {
                page: 'login',
                pageTitle: 'Kirish',
                user: null,
                data: { email },
                flash: { type: 'error', msg: 'Email va parolni kiriting' }
            });
        }

        if (email === 'admin@poliklinika.uz' && password === 'admin123') {
            const token = jwt.sign(
                {
                    id: 1,
                    email: 'admin@poliklinika.uz',
                    name: 'Admin',
                    role: 'admin'
                },
                process.env.JWT_SECRET || 'poliklinika_secret_2024',
                { expiresIn: '24h' }
            );
            
            res.cookie('token', token, {
                httpOnly: true,
                maxAge: 24 * 60 * 60 * 1000
            });
            
            return res.redirect('/dashboard');
        }

        const user = await User.findOne({ where: { email: email.toLowerCase() } });
        
        if (!user) {
            return res.render('index', {
                page: 'login',
                pageTitle: 'Kirish',
                user: null,
                data: { email },
                flash: { type: 'error', msg: 'Email yoki parol noto\'g\'ri' }
            });
        }

        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
            return res.render('index', {
                page: 'login',
                pageTitle: 'Kirish',
                user: null,
                data: { email },
                flash: { type: 'error', msg: 'Email yoki parol noto\'g\'ri' }
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role
            },
            process.env.JWT_SECRET || 'poliklinika_secret_2024',
            { expiresIn: '24h' }
        );

        res.cookie('token', token, {
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000
        });

        res.redirect('/dashboard');
        
    } catch (error) {
        console.error('Login error:', error);
        res.render('index', {
            page: 'login',
            pageTitle: 'Kirish',
            user: null,
            data: { email: req.body.email },
            flash: { type: 'error', msg: 'Server xatosi: ' + error.message }
        });
    }
});

app.get('/register', (req, res) => {
    if (req.cookies && req.cookies.token) {
        return res.redirect('/dashboard');
    }
    
    res.render('index', {
        page: 'register',
        pageTitle: 'Ro\'yxatdan o\'tish',
        user: null,
        data: {},
        flash: null
    });
});

app.post('/register', async (req, res) => {
    try {
        const { firstName, lastName, email, phone, password, confirmPassword } = req.body;
        
        if (!firstName || !lastName || !email || !password || !confirmPassword) {
            return res.render('index', {
                page: 'register',
                pageTitle: 'Ro\'yxatdan o\'tish',
                user: null,
                data: req.body,
                flash: { type: 'error', msg: 'Barcha maydonlarni to\'ldiring' }
            });
        }
        
        if (password !== confirmPassword) {
            return res.render('index', {
                page: 'register',
                pageTitle: 'Ro\'yxatdan o\'tish',
                user: null,
                data: req.body,
                flash: { type: 'error', msg: 'Parollar mos kelmadi' }
            });
        }
        
        if (password.length < 6) {
            return res.render('index', {
                page: 'register',
                pageTitle: 'Ro\'yxatdan o\'tish',
                user: null,
                data: req.body,
                flash: { type: 'error', msg: 'Parol kamida 6 belgidan iborat bo\'lishi kerak' }
            });
        }
        
        const existingUser = await User.findOne({ where: { email: email.toLowerCase() } });
        if (existingUser) {
            return res.render('index', {
                page: 'register',
                pageTitle: 'Ro\'yxatdan o\'tish',
                user: null,
                data: req.body,
                flash: { type: 'error', msg: 'Bu email allaqachon ro\'yxatdan o\'tgan' }
            });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            email: email.toLowerCase(),
            passwordHash: hashedPassword,
            name: `${firstName} ${lastName}`,
            phone: phone || null,
            role: 'staff'
        });
        
        const token = jwt.sign(
            {
                id: newUser.id,
                email: newUser.email,
                name: newUser.name,
                role: newUser.role
            },
            process.env.JWT_SECRET || 'poliklinika_secret_2024',
            { expiresIn: '24h' }
        );
        
        res.cookie('token', token, {
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000
        });
        
        res.redirect('/dashboard');
        
    } catch (error) {
        console.error('Registration error:', error);
        res.render('index', {
            page: 'register',
            pageTitle: 'Ro\'yxatdan o\'tish',
            user: null,
            data: req.body,
            flash: { type: 'error', msg: 'Ro\'yxatdan o\'tishda xatolik: ' + error.message }
        });
    }
});

app.get('/dashboard', ensureAuth, async (req, res) => {
    try {
        const stats = {
            patients: await Patient.count(),
            doctors: await Doctor.count(),
            appointments: await Appointment.count(),
            appointmentsToday: await Appointment.count({
                where: {
                    date: {
                        [Op.gte]: new Date().setHours(0, 0, 0, 0),
                        [Op.lt]: new Date().setHours(23, 59, 59, 999)
                    }
                }
            })
        };
        
        res.render('index', {
            page: 'dashboard',
            pageTitle: 'Boshqaruv Paneli',
            user: req.user,
            data: { stats },
            flash: null
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.render('index', {
            page: 'dashboard',
            pageTitle: 'Boshqaruv Paneli',
            user: req.user,
            data: { stats: { patients: 0, doctors: 0, appointments: 0, appointmentsToday: 0 } },
            flash: { type: 'error', msg: 'Ma\'lumotlarni yuklashda xatolik' }
        });
    }
});
app.get('/patients', ensureAuth, async (req, res) => {
    try {
        const patients = await Patient.findAll({
            order: [['createdAt', 'DESC']],
            limit: 50
        });
        
        res.render('index', {
            page: 'patients',
            pageTitle: 'Bemorlar',
            user: req.user,
            data: { patients },
            flash: null
        });
    } catch (error) {
        console.error('Patients error:', error);
        res.render('index', {
            page: 'patients',
            pageTitle: 'Bemorlar',
            user: req.user,
            data: { patients: [] },
            flash: { type: 'error', msg: 'Bemorlarni yuklashda xatolik' }
        });
    }
});

app.get('/patients/new', ensureAuth, (req, res) => {
    res.render('index', {
        page: 'patient_new',
        pageTitle: 'Yangi Bemor',
        user: req.user,
        data: {},
        flash: null
    });
});

app.post('/patients', ensureAuth, async (req, res) => {
    try {
        const { firstName, lastName, phone, email, gender, address, diagnosis } = req.body;
        
        await Patient.create({
            firstName,
            lastName,
            phone: phone || null,
            email: email || null,
            gender: gender || null,
            address: address || null,
            diagnosis: diagnosis || null
        });
        
        res.redirect('/patients');
    } catch (error) {
        console.error('Create patient error:', error);
        res.render('index', {
            page: 'patient_new',
            pageTitle: 'Yangi Bemor',
            user: req.user,
            data: req.body,
            flash: { type: 'error', msg: 'Bemor qo\'shishda xatolik' }
        });
    }
});

app.get('/doctors', ensureAuth, async (req, res) => {
    try {
        const doctors = await Doctor.findAll({
            order: [['name', 'ASC']]
        });
        
        res.render('index', {
            page: 'doctors',
            pageTitle: 'Shifokorlar',
            user: req.user,
            data: { doctors },
            flash: null
        });
    } catch (error) {
        console.error('Doctors error:', error);
        res.render('index', {
            page: 'doctors',
            pageTitle: 'Shifokorlar',
            user: req.user,
            data: { doctors: [] },
            flash: { type: 'error', msg: 'Shifokorlarni yuklashda xatolik' }
        });
    }
});

app.get('/appointments', ensureAuth, async (req, res) => {
    try {
        const appointments = await Appointment.findAll({
            include: [
                { model: Patient, attributes: ['firstName', 'lastName', 'phone'] },
                { model: Doctor, attributes: ['name', 'specialization'] }
            ],
            order: [['date', 'DESC']],
            limit: 50
        });
        
        const patients = await Patient.findAll({ limit: 100 });
        const doctors = await Doctor.findAll({ limit: 100 });
        
        res.render('index', {
            page: 'appointments',
            pageTitle: 'Navbatlar',
            user: req.user,
            data: { appointments, patients, doctors },
            flash: null
        });
    } catch (error) {
        console.error('Appointments error:', error);
        res.render('index', {
            page: 'appointments',
            pageTitle: 'Navbatlar',
            user: req.user,
            data: { appointments: [], patients: [], doctors: [] },
            flash: { type: 'error', msg: 'Navbatlarni yuklashda xatolik' }
        });
    }
});

app.post('/appointments', ensureAuth, async (req, res) => {
    try {
        const { patientId, doctorId, date, reason } = req.body;
        
        if (!patientId || !doctorId || !date) {
            return res.redirect('/appointments');
        }
        
        await Appointment.create({
            patientId,
            doctorId,
            date: new Date(date),
            reason: reason || null,
            status: 'scheduled'
        });
        
        res.redirect('/appointments');
    } catch (error) {
        console.error('Create appointment error:', error);
        res.redirect('/appointments');
    }
});

app.get('/logout', (req, res) => {
    res.clearCookie('token');
    res.redirect('/login');
});

app.get('/settings', ensureAuth, (req, res) => {
    res.render('index', {
        page: 'settings',
        pageTitle: 'Sozlamalar',
        user: req.user,
        data: {},
        flash: null
    });
});

app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        database: sequelize.authenticate ? 'Connected' : 'Demo Mode'
    });
});

app.use((req, res) => {
    res.status(404).render('index', {
        page: '404',
        pageTitle: 'Sahifa Topilmadi',
        user: req.user || null,
        data: {},
        flash: null
    });
});

async function startServer() {
    const dbConnected = await initDb();
    
    if (dbConnected) {
        try {
            await sequelize.sync({ alter: true });
            console.log('✅ Database synchronized');
            
            await createDemoData();
        } catch (error) {
            console.error('❌ Database sync error:', error.message);
            console.log('ℹ️ Continuing in demo mode...');
        }
    }
    
    app.listen(PORT, () => {
        console.log('='.repeat(50));
        console.log('🚀 POLIKLINIKA TIZIMI ISHGA TUSHDI');
        console.log('='.repeat(50));
        console.log(`📡 Server: http://localhost:${PORT}`);
        console.log(`👤 Demo login: admin@poliklinika.uz / admin123`);
        console.log(`🔗 Login sahifasi: http://localhost:${PORT}/login`);
        console.log(`🔗 Register sahifasi: http://localhost:${PORT}/register`);
        console.log(`🔗 Dashboard: http://localhost:${PORT}/dashboard`);
        console.log(`🔗 Test endpoint: http://localhost:${PORT}/health`);
        console.log('='.repeat(50));
    });
}

startServer().catch(error => {
    console.error('❌ Server startup failed:', error);
    process.exit(1);
});