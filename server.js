const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = process.env.PORT || 3000;
const STUDENTS_FILE = path.join(__dirname, 'students.json');

if (!fs.existsSync(STUDENTS_FILE)) {
    fs.writeFileSync(STUDENTS_FILE, JSON.stringify([], null, 2));
}

function readStudents() {
    try {
        const data = fs.readFileSync(STUDENTS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Error reading students file:', error.message);
        return [];
    }
}


function writeStudents(students) {
    try {
        fs.writeFileSync(STUDENTS_FILE, JSON.stringify(students, null, 2));
        return true;
    } catch (error) {
        console.error('Error writing to students file:', error.message);
        return false;
    }
}


function generateSequentialId(students) {
    if (students.length === 0) {
        return "1"; 
    }


    let maxId = 0;
    for (const student of students) {

        const idNum = parseInt(student.id);
        if (!isNaN(idNum) && idNum > maxId) {
            maxId = idNum;
        }
    }

    return (maxId + 1).toString();
}


function validateStudentData(name, grade, course) {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return { valid: false, message: 'Name is required and must be a non-empty string' };
    }


    if (grade === undefined || grade === null || isNaN(Number(grade))) {
        return { valid: false, message: 'Grade is required and must be a number between 0.00 and 4.00' };
    }
    const gradeNum = Number(grade);
    if (gradeNum < 0.00 || gradeNum >= 4.00) {
        return { valid: false, message: 'Grade must be between 0.00 and 4.00' };
    }

    if (!course || typeof course !== 'string' || course.trim().length === 0) {
        return { valid: false, message: 'Course is required and must be a non-empty string' };
    }

    return { valid: true };
}


function validateGrade(grade) {
    if (grade === undefined || grade === null || isNaN(Number(grade))) {
        return { valid: false, message: 'Grade must be a number between 0.00 and 4.00' };
    }
    const gradeNum = Number(grade);
    if (gradeNum < 0.00 || gradeNum >= 4.00) {
        return { valid: false, message: 'Grade must be between 0.00 and 4.00' };
    }
    return { valid: true };
}

function parseUrl(urlString) {
    const url = new URL(urlString, `http://localhost:${PORT}`);
    return {
        pathname: url.pathname,
        searchParams: url.searchParams
    };
}


function sendResponse(res, statusCode, data) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end(JSON.stringify(data));
}


function handleGetAllStudents(res) {
    const students = readStudents();
    sendResponse(res, 200, students);
}


function handleGetStudentById(res, id) {
    const students = readStudents();
    const student = students.find(s => s.id === id);

    if (!student) {
        return sendResponse(res, 404, { message: `Student with ID ${id} not found` });
    }
    sendResponse(res, 200, student);
}

function handleCreateStudent(req, res) {
    let body = '';

    req.on('data', chunk => {
        body += chunk.toString();
    });

    req.on('end', () => {
        try {
            const { id, name, grade, course } = JSON.parse(body);

            const validation = validateStudentData(name, grade, course);
            if (!validation.valid) {
                return sendResponse(res, 400, { message: validation.message });
            }

            const students = readStudents();

            let finalId;
            let idSource = '';

            if (id) {
                const existingStudent = students.find(s => s.id === id);
                if (existingStudent) {
                    return sendResponse(res, 400, {
                        success: false,
                        message: `Student with ID ${id} already exists. Please use a different ID.`
                    });
                }
                finalId = id;
                idSource = 'your provided';
            } else {
                // Generate sequential ID
                finalId = generateSequentialId(students);
                idSource = 'auto-generated sequential';
            }

            const newStudent = {
                id: finalId,
                name: name.trim(),
                grade: Number(grade),
                course: course.trim()
            };

            students.push(newStudent);

            if (!writeStudents(students)) {
                return sendResponse(res, 500, { message: 'Failed to save student data' });
            }
            sendResponse(res, 201, newStudent);

        } catch (error) {
            sendResponse(res, 400, {
                success: false,
                message: 'Invalid JSON format in request body'
            });
        }
    });
}

function handleUpdateStudent(req, res, id) {
    let body = '';

    req.on('data', chunk => {
        body += chunk.toString();
    });

    req.on('end', () => {
        try {
            const updates = JSON.parse(body);
            const students = readStudents();
            const studentIndex = students.findIndex(s => s.id === id);

            if (studentIndex === -1) {
                return sendResponse(res, 404, { message: `Student with ID ${id} not found` });
            }

            // Apply updates with validation
            const updatedStudent = { ...students[studentIndex] };

            if (updates.id !== undefined) {
                if (typeof updates.id === 'string' && updates.id.trim().length > 0) {
                    const newId = updates.id.trim();
                    // Allow same ID (no-op), reject if another student already uses it
                    if (newId !== id) {
                        const idTaken = students.find(s => s.id === newId);
                        if (idTaken) {
                            return sendResponse(res, 400, {
                                success: false,
                                message: `Student with ID ${newId} already exists. Please use a different ID.`
                            });
                        }
                    }
                    updatedStudent.id = newId;
                } else {
                    return sendResponse(res, 400, {
                        success: false,
                        message: 'ID must be a non-empty string'
                    });
                }
            }

            if (updates.name !== undefined) {
                if (typeof updates.name === 'string' && updates.name.trim().length > 0) {
                    updatedStudent.name = updates.name.trim();
                } else {
                    return sendResponse(res, 400, {
                        success: false,
                        message: 'Name must be a non-empty string'
                    });
                }
            }

            if (updates.grade !== undefined) {
                const gradeValidation = validateGrade(updates.grade);
                if (!gradeValidation.valid) {
                    return sendResponse(res, 400, {
                        success: false,
                        message: gradeValidation.message
                    });
                }
                updatedStudent.grade = Number(updates.grade);
            }

            if (updates.course !== undefined) {
                if (typeof updates.course === 'string' && updates.course.trim().length > 0) {
                    updatedStudent.course = updates.course.trim();
                } else {
                    return sendResponse(res, 400, {
                        success: false,
                        message: 'Course must be a non-empty string'
                    });
                }
            }

            students[studentIndex] = updatedStudent;

            if (!writeStudents(students)) {
                return sendResponse(res, 500, { message: 'Failed to update student data' });
            }
            sendResponse(res, 200, updatedStudent);

        } catch (error) {
            sendResponse(res, 400, {
                success: false,
                message: 'Invalid JSON format in request body'
            });
        }
    });
}

function handleDeleteStudent(res, id) {
    const students = readStudents();
    const studentIndex = students.findIndex(s => s.id === id);

    if (studentIndex === -1) {
        return sendResponse(res, 404, { message: `Student with ID ${id} not found` });
    }

    const deletedStudent = students.splice(studentIndex, 1)[0];

    if (!writeStudents(students)) {
        return sendResponse(res, 500, { message: 'Failed to delete student data' });
    }
    sendResponse(res, 200, deletedStudent);
}

const server = http.createServer((req, res) => {
    const { pathname } = parseUrl(req.url);
    const method = req.method;

    console.log(`${method} ${pathname}`);

    if (method === 'OPTIONS') {
        res.writeHead(200, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
        return;
    }

    if (pathname === '/students' && method === 'GET') {
        handleGetAllStudents(res);
    }

    else if (pathname.startsWith('/students/') && method === 'GET') {
        const rawId = pathname.split('/')[2];
        const id = rawId ? decodeURIComponent(rawId).trim() : '';
        if (id) {
            handleGetStudentById(res, id);
        } else {
            sendResponse(res, 400, { message: 'Student ID is required' });
        }
    }

    else if (pathname === '/students' && method === 'POST') {
        handleCreateStudent(req, res);
    }

    else if (pathname.startsWith('/students/') && method === 'PUT') {
        const rawId = pathname.split('/')[2];
        const id = rawId ? decodeURIComponent(rawId).trim() : '';
        if (id) {
            handleUpdateStudent(req, res, id);
        } else {
            sendResponse(res, 400, { message: 'Student ID is required' });
        }
    }

    else if (pathname.startsWith('/students/') && method === 'DELETE') {
        const rawId = pathname.split('/')[2];
        const id = rawId ? decodeURIComponent(rawId).trim() : '';
        if (id) {
            handleDeleteStudent(res, id);
        } else {
            sendResponse(res, 400, { message: 'Student ID is required' });
        }
    }

    else {
        sendResponse(res, 404, { message: `Route ${method} ${pathname} not found` });
    }
});


server.listen(PORT, () => {
    console.log('=================================');
    console.log('🎓 Student Record API Server');
    console.log('=================================');
    console.log(`📍 Server running at: http://localhost:${PORT}`);
});

process.on('SIGINT', () => {
    console.log('\n\n🛑 Server shutting down...');
    server.close(() => {
        console.log('✓ Server closed successfully');
        process.exit(0);
    });
});