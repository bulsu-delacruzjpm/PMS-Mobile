import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { SafeAreaView, StatusBar, Text, TextInput, TouchableOpacity, View, ScrollView, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { setSignup, getSignup } from '../_lib/signupStore';

export default function DetailsVehicle() {
  const router = useRouter();
  const initial = getSignup();
  const [s, setS] = useState(initial);

  // Two independent arrays (departments and programs). They do not interact.

  // --- Independent arrays: departments and programs ---
  // The UI should use these two arrays and they must not interact.
  const departments: string[] = [
    'College of Arts and Letters',
    'College of Architecture and Fine Arts',
    'College of Business Administration',
    'College of Criminal Justice Education',
    'College of Education',
    'College of Engineering',
    'College of Hospitality and Tourism Management',
    'College of Industrial Technology',
    'College of Information and Communications Technology',
    'College of Law',
    'College of Nursing',
    'College of Science',
    'College of Social Sciences and Philosophy',
    'College of Sports, Exercise and Recreation'
  ];

  const programs: string[] = [
    'BA in Broadcasting',
    'BA in Journalism',
    'BA in Theater Arts',
    'BA in English Language Studies',
    'BS in Architecture',
    'BS in Interior Design',
    'Bachelor of Fine Arts',
    'BS in Accountancy',
    'BS in Business Administration',
    'BS in Entrepreneurship',
    'BS in Criminology',
    'BS in Forensic Science',
    'Bachelor of Elementary Education',
    'Bachelor of Secondary Education',
    'Bachelor of Early Childhood Education',
    'Bachelor of Physical Education',
    'BS in Civil Engineering',
    'BS in Electrical Engineering',
    'BS in Mechanical Engineering',
    'BS in Electronics Engineering',
    'BS in Computer Engineering',
    'BS in Industrial Engineering',
    'BS in Hospitality Management',
    'BS in Tourism Management',
    'BS in Industrial Technology',
    'BS in Information Technology',
    'BS in Computer Science',
    'BS in Information Systems',
    'Juris Doctor (Law Degree)',
    'BS in Nursing',
    'BS in Biology',
    'BS in Chemistry',
    'BS in Mathematics',
    'BS in Environmental Science',
    'BA in Political Science',
    'BA in Psychology',
    'BA in Sociology',
    'BS in Exercise and Sports Sciences'
  ];

  // Map programs by department so course options can be filtered when a
  // department is selected. This keeps courses related to their colleges.
  const programsByDept: Record<string, string[]> = {
    'College of Arts and Letters': [
      'BA in Broadcasting',
      'BA in Journalism',
      'BA in Theater Arts',
      'BA in English Language Studies'
    ],
    'College of Architecture and Fine Arts': [
      'BS in Architecture',
      'BS in Interior Design',
      'Bachelor of Fine Arts'
    ],
    'College of Business Administration': [
      'BS in Accountancy',
      'BS in Business Administration',
      'BS in Entrepreneurship'
    ],
    'College of Criminal Justice Education': [
      'BS in Criminology',
      'BS in Forensic Science'
    ],
    'College of Education': [
      'Bachelor of Elementary Education',
      'Bachelor of Secondary Education',
      'Bachelor of Early Childhood Education',
      'Bachelor of Physical Education'
    ],
    'College of Engineering': [
      'BS in Civil Engineering',
      'BS in Electrical Engineering',
      'BS in Mechanical Engineering',
      'BS in Electronics Engineering',
      'BS in Computer Engineering',
      'BS in Industrial Engineering'
    ],
    'College of Hospitality and Tourism Management': [
      'BS in Hospitality Management',
      'BS in Tourism Management'
    ],
    'College of Industrial Technology': [
      'BS in Industrial Technology'
    ],
    'College of Information and Communications Technology': [
      'BS in Information Technology',
      'BS in Computer Science',
      'BS in Information Systems'
    ],
    'College of Law': [
      'Juris Doctor (Law Degree)'
    ],
    'College of Nursing': [
      'BS in Nursing'
    ],
    'College of Science': [
      'BS in Biology',
      'BS in Chemistry',
      'BS in Mathematics',
      'BS in Environmental Science'
    ],
    'College of Social Sciences and Philosophy': [
      'BA in Political Science',
      'BA in Psychology',
      'BA in Sociology'
    ],
    'College of Sports, Exercise and Recreation': [
      'BS in Exercise and Sports Sciences'
    ]
  };

  const getProgramsForDept = (dept: string) => {
    if (!dept) return [];
    return programsByDept[dept] || [];
  };

  // Preload test data when there is no current name/contact to avoid validation issues.
  useEffect(() => {
    const cur = getSignup();
    // If firstname/lastname or contact is missing, populate with test values
    if ((!cur.firstname || !cur.firstname.trim()) || (!cur.lastname || !cur.lastname.trim()) || (!cur.contact_number || !cur.contact_number.trim())) {
      const suffix = Math.floor(1000 + Math.random() * 9000).toString();
      const randDept = departments[Math.floor(Math.random() * departments.length)];
      const randProg = programs[Math.floor(Math.random() * programs.length)];
      // Generate a valid Philippines contact +63XXXXXXXXXX (10 digits after +63)
      const randTen = (Math.floor(Math.random() * 9000000000) + 1000000000).toString();
      const contact = '+63' + randTen;
      const studentNo = 'S' + suffix;
      setSignup({ firstname: 'Test' + suffix, lastname: 'User' + suffix, contact_number: contact, department: randDept, course: randProg, student_no: studentNo });
      // update local state so inputs show the new values immediately
      setS(getSignup());
    } else {
      // keep local state synced
      setS(cur);
    }
  }, []);

  // If the department changes and the currently selected course is not part
  // of that department, clear the course selection to avoid invalid combos.
  useEffect(() => {
    const cur = getSignup();
    const dept = String(cur.department || '');
    const course = String(cur.course || '');
    const allowed = getProgramsForDept(dept);
    if (course && allowed.indexOf(course) === -1) {
      setSignup({ course: '' });
      setS(getSignup());
    }
  }, [s.department]);

  function validateAndNext() {
    const cur = getSignup();
    const errs: string[] = [];
    if (!cur.firstname || !cur.firstname.trim()) errs.push('First name is required');
    if (!cur.lastname || !cur.lastname.trim()) errs.push('Last name is required');
    // contact number: accept +63XXXXXXXXXX or 09XXXXXXXXX
    const phone = (cur.contact_number || '').replace(/\s+/g, '');
    if (!phone || !(phone.match(/^\+63[0-9]{9,10}$/) || phone.match(/^09[0-9]{9}$/))) {
      errs.push('Contact number must be in Philippines format (e.g. +639123456789 or 09123456789)');
    }
    // plate validation: require at least 2 chars and alnum/hyphen
    const plate = (cur.plate_number || '').trim();
    if (!plate || !/^[A-Z0-9\- ]{2,15}$/i.test(plate)) errs.push('Plate number is invalid or missing');
    if (String(cur.role) === '3') {
      if (!cur.student_no || !cur.student_no.trim()) errs.push('Student number is required');
      if (!cur.course || !cur.course.trim()) errs.push('Course is required');
      if (!cur.department || !cur.department.trim()) errs.push('Department is required');
    }
    if (errs.length) return Alert.alert('Validation', errs.join('\n'));
    // normalize contact if starts with 09 -> convert to +63
    if (phone.startsWith('09')) {
      const converted = '+63' + phone.slice(1);
      setSignup({ contact_number: converted });
    }
    router.push({ pathname: '/login/Confirm' } as any);
  }

  return (
    <SafeAreaView className="flex-1 bg-white px-6">
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Text className="text-2xl font-bold mt-8">Your information</Text>
          <View className="mt-2">
            <Text className="text-sm text-gray-600">Step 3 of 5</Text>
          </View>
          <View className="mt-6">
          <TouchableOpacity className="mb-4 px-4 py-2 border rounded" onPress={() => {
            const suffix = Math.floor(1000 + Math.random() * 9000).toString();
            const baseFirst = 'Test';
            const baseLast = 'User';
            const studentNo = 'S' + suffix;
            const randDept = departments[Math.floor(Math.random() * departments.length)];
            const randProg = programs[Math.floor(Math.random() * programs.length)];
            const randTen = (Math.floor(Math.random() * 9000000000) + 1000000000).toString();
            const contact = '+63' + randTen;
            setSignup({ firstname: baseFirst + suffix, lastname: baseLast + suffix, contact_number: contact, department: randDept, course: randProg, student_no: studentNo });
            setS(getSignup());
          }}>
            <Text>Auto-fill test data</Text>
          </TouchableOpacity>
        <Text>First name</Text>
        <TextInput defaultValue={s.firstname} onChangeText={(t) => setSignup({ firstname: t })} className="border p-2 rounded mt-1" />
  <Text className="mt-3">Middle name (optional)</Text>
  <TextInput defaultValue={s.middlename} onChangeText={(t) => setSignup({ middlename: t })} className="border p-2 rounded mt-1" />
        <Text className="mt-3">Last name</Text>
        <TextInput defaultValue={s.lastname} onChangeText={(t) => setSignup({ lastname: t })} className="border p-2 rounded mt-1" />

        {/* role-specific fields */}
        {String(s.role) === '3' && (
          <>
            <Text className="mt-3">Student No.</Text>
            <TextInput defaultValue={s.student_no} onChangeText={(t) => setSignup({ student_no: t })} className="border p-2 rounded mt-1" />
            <Text className="mt-3">Year/Section</Text>
            <TextInput defaultValue={s.yr_section} onChangeText={(t) => setSignup({ yr_section: t })} className="border p-2 rounded mt-1" />
          </>
        )}
        {String(s.role) === '4' && (
          <>
            <Text className="mt-3">Faculty ID</Text>
            <TextInput defaultValue={s.faculty_id} onChangeText={(t) => setSignup({ faculty_id: t })} className="border p-2 rounded mt-1" />
            <Text className="mt-3">Position</Text>
            <TextInput defaultValue={s.position} onChangeText={(t) => setSignup({ position: t })} className="border p-2 rounded mt-1" />
          </>
        )}

        {String(s.role) === '5' && (
          <>
            <Text className="mt-3">Employee ID</Text>
            <TextInput defaultValue={s.employee_id} onChangeText={(t) => setSignup({ employee_id: t })} className="border p-2 rounded mt-1" />
            <Text className="mt-3">Position</Text>
            <TextInput defaultValue={s.position} onChangeText={(t) => setSignup({ position: t })} className="border p-2 rounded mt-1" />
          </>
        )}

        <Text className="mt-3">Contact number</Text>
        <TextInput defaultValue={s.contact_number || '+63'} onChangeText={(t) => setSignup({ contact_number: t })} keyboardType="phone-pad" placeholder="+63 912 345 6789" className="border p-2 rounded mt-1" />

        <Text className="mt-3">Department</Text>
        <View className="border rounded mt-1">
          <Picker selectedValue={s.department || ''} onValueChange={(v) => {
              const dept = String(v);
              // update local state immediately so the course picker can read the selected department
              setS(prev => ({ ...prev, department: dept, course: '' } as any));
              // persist to signup store
              setSignup({ department: dept, course: '' });
            }}>
            <Picker.Item label="Select department" value="" />
            {departments.map((d: string) => <Picker.Item key={d} label={d} value={d} />)}
          </Picker>
        </View>
        {/* Course picker: appears under Department and is filtered by department */}
        <Text className="mt-3">Course</Text>
        <View className="border rounded mt-1">
          <Picker
            selectedValue={s.course || ''}
            onValueChange={(v) => {
              const course = String(v);
              setS(prev => ({ ...prev, course } as any));
              setSignup({ course });
            }}
          >
            <Picker.Item label="Select course" value="" />
            {getProgramsForDept(String(s.department || '')).map((c: string) => (
              <Picker.Item key={c} label={c} value={c} />
            ))}
          </Picker>
        </View>
  <Text className="mt-3">Plate number</Text>
  <TextInput defaultValue={s.plate_number} onChangeText={(t) => setSignup({ plate_number: t.toUpperCase() })} className="border p-2 rounded mt-1" autoCapitalize="characters" />

  <Text className="mt-3">Vehicle type</Text>
  <View className="border rounded mt-1">
    <Picker selectedValue={s.vehicle_type || 'car'} onValueChange={(v) => setSignup({ vehicle_type: String(v) })}>
      <Picker.Item label="Car" value="car" />
      <Picker.Item label="Motorcycle" value="motorcycle" />
    </Picker>
  </View>

  <Text className="mt-3">Vehicle color</Text>
  <TextInput defaultValue={s.vehicle_color} onChangeText={(t) => setSignup({ vehicle_color: t })} className="border p-2 rounded mt-1" />

  <Text className="mt-3">Brand</Text>
  <TextInput defaultValue={s.brand} onChangeText={(t) => setSignup({ brand: t })} className="border p-2 rounded mt-1" />

  <Text className="mt-3">Model</Text>
  <TextInput defaultValue={s.model} onChangeText={(t) => setSignup({ model: t })} className="border p-2 rounded mt-1" />

          </View>

          <View className="mt-6 flex-row justify-between">
          <TouchableOpacity className="px-4 py-2" onPress={() => router.back()}>
            <Text>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity className="bg-bsu rounded-full py-3 items-center px-6" onPress={validateAndNext}>
            <Text className="text-white">Next</Text>
          </TouchableOpacity>
            </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
