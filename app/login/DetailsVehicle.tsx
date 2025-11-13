import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { setSignup, getSignup } from '../_lib/signupStore';

// --- Data (Unchanged) ---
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
  'College of Sports, Exercise and Recreation',
];

const programs: string[] = [
  /* ...all your programs... */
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
  'BS in Exercise and Sports Sciences',
];

const programsByDept: Record<string, string[]> = {
  'College of Arts and Letters': [
    'BA in Broadcasting',
    'BA in Journalism',
    'BA in Theater Arts',
    'BA in English Language Studies',
  ],
  'College of Architecture and Fine Arts': [
    'BS in Architecture',
    'BS in Interior Design',
    'Bachelor of Fine Arts',
  ],
  'College of Business Administration': [
    'BS in Accountancy',
    'BS in Business Administration',
    'BS in Entrepreneurship',
  ],
  'College of Criminal Justice Education': [
    'BS in Criminology',
    'BS in Forensic Science',
  ],
  'College of Education': [
    'Bachelor of Elementary Education',
    'Bachelor of Secondary Education',
    'Bachelor of Early Childhood Education',
    'Bachelor of Physical Education',
  ],
  'College of Engineering': [
    'BS in Civil Engineering',
    'BS in Electrical Engineering',
    'BS in Mechanical Engineering',
    'BS in Electronics Engineering',
    'BS in Computer Engineering',
    'BS in Industrial Engineering',
  ],
  'College of Hospitality and Tourism Management': [
    'BS in Hospitality Management',
    'BS in Tourism Management',
  ],
  'College of Industrial Technology': ['BS in Industrial Technology'],
  'College of Information and Communications Technology': [
    'BS in Information Technology',
    'BS in Computer Science',
    'BS in Information Systems',
  ],
  'College of Law': ['Juris Doctor (Law Degree)'],
  'College of Nursing': ['BS in Nursing'],
  'College of Science': [
    'BS in Biology',
    'BS in Chemistry',
    'BS in Mathematics',
    'BS in Environmental Science',
  ],
  'College of Social Sciences and Philosophy': [
    'BA in Political Science',
    'BA in Psychology',
    'BA in Sociology',
  ],
  'College of Sports, Exercise and Recreation': [
    'BS in Exercise and Sports Sciences',
  ],
};

const getProgramsForDept = (dept: string) => {
  if (!dept) return [];
  return programsByDept[dept] || [];
};

/**
 * A helper component to standardize form field styling.
 */
const FormField = ({
  label,
  children,
  optional = false,
}: {
  label: string;
  children: React.ReactNode;
  optional?: boolean;
}) => (
  <View>
    <View className="flex-row justify-between items-center mb-1.5">
      <Text className="text-sm font-medium text-gray-700">{label}</Text>
      {optional && <Text className="text-xs text-gray-500">Optional</Text>}
    </View>
    {children}
  </View>
);

export default function DetailsVehicle() {
  const router = useRouter();
  const initial = getSignup();
  const [s, setS] = useState(initial);

  // --- All Hooks (useEffect, etc.) ---
  // (No changes to any logic)
  useEffect(() => {
    const cur = getSignup();
    if (
      !cur.firstname?.trim() ||
      !cur.lastname?.trim() ||
      !cur.contact_number?.trim()
    ) {
      const suffix = Math.floor(1000 + Math.random() * 9000).toString();
      const randDept = departments[Math.floor(Math.random() * departments.length)];
      const randProg = programs[Math.floor(Math.random() * programs.length)];
      const randTen = (
        Math.floor(Math.random() * 9000000000) + 1000000000
      ).toString();
      const contact = '+63' + randTen;
      const studentNo = 'S' + suffix;
      setSignup({
        firstname: 'Test' + suffix,
        lastname: 'User' + suffix,
        contact_number: contact,
        department: randDept,
        course: randProg,
        student_no: studentNo,
      });
      setS(getSignup());
    } else {
      setS(cur);
    }
  }, []);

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
    if (!cur.firstname?.trim()) errs.push('First name is required');
    if (!cur.lastname?.trim()) errs.push('Last name is required');
    
    const phone = (cur.contact_number || '').replace(/\s+/g, '');
    if (!phone || !(phone.match(/^\+63[0-9]{9,10}$/) || phone.match(/^09[0-9]{9}$/))) {
      errs.push('Contact number must be in Philippines format (e.g. +639123456789 or 09123456789)');
    }
    
    const plate = (cur.plate_number || '').trim();
    if (!plate || !/^[A-Z0-9\- ]{2,15}$/i.test(plate)) errs.push('Plate number is invalid or missing');
    
    if (String(cur.role) === '3') {
      if (!cur.student_no?.trim()) errs.push('Student number is required');
      if (!cur.course?.trim()) errs.push('Course is required');
      if (!cur.department?.trim()) errs.push('Department is required');
    }
    
    if (errs.length) return Alert.alert('Validation Error', errs.join('\n'));
    
    if (phone.startsWith('09')) {
      const converted = '+63' + phone.slice(1);
      setSignup({ contact_number: converted });
    }
    router.push({ pathname: '/login/Confirm' } as any);
  }

  // Helper function for the auto-fill button
  const handleAutofill = () => {
    const suffix = Math.floor(1000 + Math.random() * 9000).toString();
    const baseFirst = 'Test';
    const baseLast = 'User';
    const studentNo = 'S' + suffix;
    const randDept = departments[Math.floor(Math.random() * departments.length)];
    // Get a valid program for the random department
    const validPrograms = getProgramsForDept(randDept);
    const randProg = validPrograms.length 
      ? validPrograms[Math.floor(Math.random() * validPrograms.length)]
      : programs[Math.floor(Math.random() * programs.length)]; // Fallback
      
    const randTen = (
      Math.floor(Math.random() * 9000000000) + 1000000000
    ).toString();
    const contact = '+63' + randTen;
    setSignup({
      firstname: baseFirst + suffix,
      lastname: baseLast + suffix,
      contact_number: contact,
      department: randDept,
      course: randProg,
      student_no: studentNo,
    });
    setS(getSignup());
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 120 }} // Add bottom padding for sticky nav
          keyboardShouldPersistTaps="handled"
        >
          {/* --- Header --- */}
          <Text className="text-3xl font-bold mt-8">Your information</Text>
          <Text className="text-base text-gray-500 mt-1">Step 3 of 5</Text>

          {/* --- Form --- */}
          <View className="mt-8 space-y-4">
            
            {/* --- Auto-fill Button (Subtle) --- */}
            <TouchableOpacity
              className="bg-gray-200 py-2 px-3 rounded-md self-start"
              onPress={handleAutofill}
            >
              <Text className="text-xs font-medium text-gray-600">
                Auto-fill test data
              </Text>
            </TouchableOpacity>

            <FormField label="First name">
              <TextInput
                defaultValue={s.firstname}
                onChangeText={(t) => setSignup({ firstname: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Juan"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Middle name" optional>
              <TextInput
                defaultValue={s.middlename}
                onChangeText={(t) => setSignup({ middlename: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Santos"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Last name">
              <TextInput
                defaultValue={s.lastname}
                onChangeText={(t) => setSignup({ lastname: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Dela Cruz"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            {/* --- Role-specific fields --- */}
            {String(s.role) === '3' && (
              <>
                <FormField label="Student No.">
                  <TextInput
                    defaultValue={s.student_no}
                    onChangeText={(t) => setSignup({ student_no: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., 2020-12345"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
                <FormField label="Year/Section">
                  <TextInput
                    defaultValue={s.yr_section}
                    onChangeText={(t) => setSignup({ yr_section: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., 3A"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
              </>
            )}

            {String(s.role) === '4' && (
              <>
                <FormField label="Faculty ID">
                  <TextInput
                    defaultValue={s.faculty_id}
                    onChangeText={(t) => setSignup({ faculty_id: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., F-123"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
                <FormField label="Position">
                  <TextInput
                    defaultValue={s.position}
                    onChangeText={(t) => setSignup({ position: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., Professor I"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
              </>
            )}

            {String(s.role) === '5' && (
              <>
                <FormField label="Employee ID">
                  <TextInput
                    defaultValue={s.employee_id}
                    onChangeText={(t) => setSignup({ employee_id: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., E-123"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
                <FormField label="Position">
                  <TextInput
                    defaultValue={s.position}
                    onChangeText={(t) => setSignup({ position: t })}
                    className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                    placeholder="e.g., Staff"
                    placeholderTextColor="#9CA3AF"
                  />
                </FormField>
              </>
            )}

            <FormField label="Contact number">
              <TextInput
                defaultValue={s.contact_number || '+63'}
                onChangeText={(t) => setSignup({ contact_number: t })}
                keyboardType="phone-pad"
                placeholder="+63 912 345 6789"
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Department">
              <View className="border border-gray-300 rounded-lg bg-white h-12 justify-center">
                <Picker
                  selectedValue={s.department || ''}
                  onValueChange={(v) => {
                    const dept = String(v);
                    setS((prev) => ({ ...prev, department: dept, course: '' } as any));
                    setSignup({ department: dept, course: '' });
                  }}
                >
                  <Picker.Item label="Select department" value="" />
                  {departments.map((d: string) => (
                    <Picker.Item key={d} label={d} value={d} />
                  ))}
                </Picker>
              </View>
            </FormField>

            <FormField label="Course">
              <View className="border border-gray-300 rounded-lg bg-white h-12 justify-center">
                <Picker
                  selectedValue={s.course || ''}
                  onValueChange={(v) => {
                    const course = String(v);
                    setS((prev) => ({ ...prev, course } as any));
                    setSignup({ course });
                  }}
                  enabled={getProgramsForDept(String(s.department || '')).length > 0}
                >
                  <Picker.Item label="Select course" value="" />
                  {getProgramsForDept(String(s.department || '')).map(
                    (c: string) => (
                      <Picker.Item key={c} label={c} value={c} />
                    )
                  )}
                </Picker>
              </View>
            </FormField>

            <FormField label="Plate number">
              <TextInput
                defaultValue={s.plate_number}
                onChangeText={(t) => setSignup({ plate_number: t.toUpperCase() })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                autoCapitalize="characters"
                placeholder="e.g., ABC 1234"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Vehicle type">
              <View className="border border-gray-300 rounded-lg bg-white h-12 justify-center">
                <Picker
                  selectedValue={s.vehicle_type || 'car'}
                  onValueChange={(v) => setSignup({ vehicle_type: String(v) })}
                >
                  <Picker.Item label="Car" value="car" />
                  <Picker.Item label="Motorcycle" value="motorcycle" />
                </Picker>
              </View>
            </FormField>

            <FormField label="Vehicle color">
              <TextInput
                defaultValue={s.vehicle_color}
                onChangeText={(t) => setSignup({ vehicle_color: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Matte Black"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Brand">
              <TextInput
                defaultValue={s.brand}
                onChangeText={(t) => setSignup({ brand: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Toyota"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>

            <FormField label="Model">
              <TextInput
                defaultValue={s.model}
                onChangeText={(t) => setSignup({ model: t })}
                className="border border-gray-300 p-3 rounded-lg text-base bg-white"
                placeholder="e.g., Vios"
                placeholderTextColor="#9CA3AF"
              />
            </FormField>
          </View>
        </ScrollView>

        {/* --- Sticky Footer Navigation --- */}
        <View className="bg-white border-t border-gray-200 px-6 py-4 flex-row justify-between items-center">
          <TouchableOpacity
            className="py-3 px-5"
            onPress={() => router.back()}
          >
            <Text className="text-base font-medium text-gray-600">Back</Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="bg-bsu rounded-full py-3 px-8 flex-row items-center" // Assuming 'bg-bsu' is your primary color
            onPress={validateAndNext}
          >
            <Text className="text-white text-base font-bold">Next</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}