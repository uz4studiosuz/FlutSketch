
import 'package:flutter_test/flutter_test.dart';
import 'package:flutsketch/codegen/schema_gen.dart';
import 'package:flutsketch/model/project.dart';

void main() {
  test('Data schema: enums and data types become Dart classes with fromJson / toJson', () {
    final p = Project.fromJson({
      'name': 'X',
      'screens': [],
      'enums': [
        {'name': 'Status', 'values': ['draft', 'published']},
      ],
      'dataTypes': [
        {'name': 'User', 'fields': [{'name': 'name', 'type': 'String'}, {'name': 'age', 'type': 'int', 'nullable': true}]},
        {'name': 'Empty', 'fields': []},
        {
          'name': 'Product',
          'fields': [
            {'name': 'title', 'type': 'String'},
            {'name': 'price', 'type': 'double'},
            {'name': 'count', 'type': 'int'},
            {'name': 'sale', 'type': 'bool'},
            {'name': 'tags', 'type': 'String', 'list': true},
            {'name': 'owner', 'type': 'User'},
            {'name': 'buyers', 'type': 'User', 'list': true},
            {'name': 'status', 'type': 'Status'},
            {'name': 'states', 'type': 'Status', 'list': true},
            {'name': 'created', 'type': 'DateTime'},
            {'name': 'dates', 'type': 'DateTime', 'list': true},
            {'name': 'color', 'type': 'Color'},
            {'name': 'meta', 'type': 'JSON'},
            {'name': 'img', 'type': 'ImagePath'},
          ],
        },
      ],
    });
    final src = dataTypesSource(p);
    expect(src, contains('enum Status { draft, published }'));
    expect(src, contains('class Product {'));
    expect(src, contains('final List<User> buyers;'));
    expect(src, contains('factory User.fromJson(Map<String, dynamic> json)'));
    expect(src, contains("'status': status.name,"));
    expect(src, contains('final int? age;'));
    expect(src, contains('Empty copyWith() => const Empty();'));
  });
}
